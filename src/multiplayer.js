// Networking layer. main.js only talks to this class.
//
// Supabase Realtime uses Broadcast for chat and movement, and Presence for the roster.
// It connects only when a player explicitly creates or joins a custom room.

import { createClient } from "@supabase/supabase-js";
import { MAX_PLAYERS } from "./config.js";

const MAX_CHAT_MESSAGES = 20;
const STATE_UPDATE_INTERVAL_MS = 200;
const ROOM_CODE_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const MAX_EPOCH_MS = 8.64e15;

function isValidTimestamp(value) {
  return Number.isFinite(value) && Math.abs(value) <= MAX_EPOCH_MS;
}

function monotonicNow() {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

export function createRoomCode() {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes]
    .map((byte) => ROOM_CODE_CHARACTERS[byte % ROOM_CODE_CHARACTERS.length])
    .join("");
}

export class Network {
  chatMessages = [];
  receivedChats = new Map();
  remoteStates = new Map();
  nextChatId = 0;
  supabase = null;
  channel = null;
  connected = false;
  localId = globalThis.crypto?.randomUUID?.() ??
    `player-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  lastPresence = null;
  lastState = null;
  lastStateSentAt = 0;
  stateTimer = null;
  stateInFlight = false;
  stateVersion = 0;

  async connect(roomCode) {
    const code = String(roomCode ?? "").trim().toUpperCase();
    if (!ROOM_CODE_PATTERN.test(code)) {
      throw new Error("Enter a valid 6-character room code.");
    }

    this.chatMessages = [];
    this.receivedChats.clear();
    this.remoteStates.clear();
    this.lastPresence = null;
    this.lastState = null;
    this.stateVersion = 0;
    this.lastStateSentAt = 0;
    this.nextChatId = 0;

    const url = import.meta.env.VITE_SUPABASE_URL;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) {
      throw new Error("Custom rooms aren't configured. Check the Supabase variables in Vercel.");
    }

    this.supabase = createClient(url, key, {
      realtime: { params: { eventsPerSecond: 10 } },
    });
    const baseRoom = import.meta.env.VITE_SUPABASE_ROOM ?? "studynest-room-01";
    this.channel = this.supabase.channel(`${baseRoom}-${code.toLowerCase()}`, {
      config: {
        private: false,
        broadcast: { self: false, ack: true },
        presence: { key: this.localId },
      },
    });

    this.channel.on("broadcast", { event: "chat" }, ({ payload }) => {
      this.addRemoteChat(payload);
    });
    this.channel.on("broadcast", { event: "player_state" }, ({ payload }) => {
      this.addRemoteState(payload);
    });
    this.channel.on("presence", { event: "sync" }, () => {
      this.sendCurrentState();
    });

    try {
      await new Promise((resolve, reject) => {
        let settled = false;
        const finish = (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          if (error) reject(error);
          else resolve();
        };
        const timeout = setTimeout(() => {
          finish(new Error("Timed out connecting to the room. Try again."));
        }, 8000);

        this.channel.subscribe((status) => {
          if (status === "SUBSCRIBED") {
            const occupants = Object.values(this.channel.presenceState())
              .filter((states) => Array.isArray(states) && states.length > 0)
              .length;
            if (occupants >= MAX_PLAYERS) {
              finish(new Error(`This room is full (${MAX_PLAYERS}/${MAX_PLAYERS}).`));
              return;
            }
            this.connected = true;
            this.lastPresence = { n: null, sh: null, st: null };
            this.channel.track(this.lastPresence).then((status) => {
              if (status !== "ok") {
                console.error("Could not publish initial room presence", status);
                finish(new Error("Supabase Realtime couldn't publish your room presence. Check the project's Realtime settings and try again."));
                return;
              }
              finish();
            }).catch((error) => {
              console.error("Could not publish initial room presence", error);
              finish(new Error("Couldn't publish your room presence. Try again."));
            });
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            finish(new Error("Couldn't connect. Check Supabase Realtime and the Vercel environment variables."));
          } else if (status === "CLOSED") {
            finish(new Error("The room connection was closed. Try again."));
          }
        });
      });
    } catch (error) {
      await this.disconnect();
      throw error;
    }

    return true;
  }

  async disconnect() {
    this.connected = false;
    if (this.stateTimer !== null) clearTimeout(this.stateTimer);
    this.stateTimer = null;
    this.stateInFlight = false;
    const channel = this.channel;
    this.channel = null;
    this.supabase = null;
    this.chatMessages = [];
    this.receivedChats.clear();
    this.remoteStates.clear();
    this.lastPresence = null;
    this.lastState = null;
    if (channel) await channel.unsubscribe();
  }

  publish(state) {
    this.lastState = state;
    this.stateVersion += 1;

    const presence = { n: state.n, sh: state.sh, st: state.st };
    if (this.connected && JSON.stringify(presence) !== JSON.stringify(this.lastPresence)) {
      this.lastPresence = presence;
      this.trackPresence(presence);
    }

    this.scheduleStateUpdate();
  }

  trackPresence(presence) {
    const channel = this.channel;
    if (!this.connected || !channel) return;
    channel.track(presence).then((status) => {
      if (status !== "ok") console.error("Could not update room roster presence", status);
    }).catch((error) => {
      console.error("Could not update room roster presence", error);
    });
  }

  scheduleStateUpdate() {
    if (!this.connected || !this.channel || this.stateInFlight || this.stateTimer !== null) return;
    const elapsed = monotonicNow() - this.lastStateSentAt;
    const delay = Math.max(0, STATE_UPDATE_INTERVAL_MS - elapsed);
    this.stateTimer = setTimeout(() => {
      this.stateTimer = null;
      void this.flushStateUpdate();
    }, delay);
  }

  async flushStateUpdate() {
    const channel = this.channel;
    if (!this.connected || !channel || this.stateInFlight || !this.lastState) return;

    const version = this.stateVersion;
    const state = this.lastState;
    this.stateInFlight = true;
    this.lastStateSentAt = monotonicNow();
    try {
      const status = await channel.send({
        type: "broadcast",
        event: "player_state",
        payload: { id: this.localId, state },
      });
      if (status !== "ok") console.error("Could not broadcast player state", status);
    } catch (error) {
      console.error("Could not broadcast player state", error);
    } finally {
      if (this.channel === channel) {
        this.stateInFlight = false;
        if (this.stateVersion !== version) this.scheduleStateUpdate();
      }
    }
  }

  sendCurrentState() {
    if (!this.connected || !this.channel || !this.lastState) return;
    this.stateVersion += 1;
    this.scheduleStateUpdate();
  }

  addRemoteState(payload) {
    const state = payload?.state;
    if (
      typeof payload?.id !== "string" ||
      typeof state?.n !== "string" ||
      !Number.isFinite(state.x) ||
      !Number.isFinite(state.z) ||
      !Number.isInteger(state.sh) ||
      !["walk", "desk", "tv"].includes(state.st)
    ) return;
    this.remoteStates.set(payload.id, state);
  }

  sendChat(text, name = "") {
    const message = {
      id: `${Date.now()}-${++this.nextChatId}`,
      text: text.trim().slice(0, 80),
      at: Date.now(),
    };
    if (!message.text) return null;
    this.chatMessages = [...this.chatMessages, message].slice(-MAX_CHAT_MESSAGES);
    if (this.connected && this.channel) {
      this.channel.send({
        type: "broadcast",
        event: "chat",
        payload: { ...message, name: name.slice(0, 12) },
      }).then((status) => {
        if (status !== "ok") console.error("Could not send room chat", status);
      }).catch((error) => {
        console.error("Could not send room chat", error);
      });
    }
    return message;
  }

  getRemotes() {
    if (!this.connected || !this.channel) return [];
    const presence = this.channel.presenceState();
    const presentIds = new Set(Object.keys(presence));
    for (const id of this.remoteStates.keys()) {
      if (!presentIds.has(id)) this.remoteStates.delete(id);
    }
    return Object.entries(presence)
      .filter(([id, states]) => id !== this.localId && states.length > 0)
      .map(([id, states]) => ({ id, ...this.remoteStates.get(id) }))
      .filter((peer) => peer.n != null)
      .slice(0, MAX_PLAYERS - 1);
  }

  getChatMessages() {
    if (!this.connected) return [];
    return this.chatMessages
      .filter((message) => isValidTimestamp(message.at))
      .map((message) => ({
        id: `local:${message.id}`,
        name: this.lastState?.n ?? "",
        text: message.text,
        at: message.at,
      }))
      .concat(this.remoteChatMessages())
      .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
      .slice(-MAX_CHAT_MESSAGES);
  }

  addRemoteChat(payload) {
    if (
      typeof payload?.id !== "string" ||
      typeof payload.text !== "string" ||
      !isValidTimestamp(payload.at)
    ) return;

    this.receivedChats.set(payload.id, {
      id: `remote:${payload.name || "Player"}:${payload.id}`,
      name: typeof payload.name === "string" ? payload.name.slice(0, 12) : "Player",
      text: payload.text.slice(0, 80),
      at: payload.at,
    });
    if (this.receivedChats.size > MAX_CHAT_MESSAGES) {
      const oldest = [...this.receivedChats.entries()]
        .sort(([, a], [, b]) => a.at - b.at)[0];
      if (oldest) this.receivedChats.delete(oldest[0]);
    }
  }

  remoteChatMessages() {
    if (!this.connected || !this.channel) return [...this.receivedChats.values()];

    return [...this.receivedChats.values()];
  }
}
