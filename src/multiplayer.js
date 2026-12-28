// Networking layer. main.js only talks to this class.
//
// Supabase Realtime uses Broadcast for chat and Presence for player state.
// It connects only when a player explicitly creates or joins a custom room.

import { createClient } from "@supabase/supabase-js";
import { MAX_PLAYERS } from "./config.js";

const MAX_CHAT_MESSAGES = 20;
const PRESENCE_UPDATE_INTERVAL_MS = 200;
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
  nextChatId = 0;
  supabase = null;
  channel = null;
  connected = false;
  localId = globalThis.crypto?.randomUUID?.() ??
    `player-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  lastPresence = null;
  lastPresenceSentAt = 0;
  presenceTimer = null;
  presenceInFlight = false;
  presenceVersion = 0;

  async connect(roomCode) {
    const code = String(roomCode ?? "").trim().toUpperCase();
    if (!ROOM_CODE_PATTERN.test(code)) {
      throw new Error("Enter a valid 6-character room code.");
    }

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
            this.lastPresence = { n: null, chat: [] };
            this.channel.track(this.lastPresence).then((status) => {
              if (status !== "ok") {
                console.error("Could not publish initial room presence", status);
                finish(new Error("Supabase Realtime couldn't publish your room presence. Check the project's Realtime settings and try again."));
                return;
              }
              this.lastPresenceSentAt = monotonicNow();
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
    if (this.presenceTimer !== null) clearTimeout(this.presenceTimer);
    this.presenceTimer = null;
    this.presenceInFlight = false;
    const channel = this.channel;
    this.channel = null;
    this.supabase = null;
    if (channel) await channel.unsubscribe();
  }

  publish(state) {
    this.lastPresence = { ...state, chat: this.chatMessages };
    this.presenceVersion += 1;
    this.schedulePresenceUpdate();
  }

  schedulePresenceUpdate() {
    if (!this.connected || !this.channel || this.presenceInFlight || this.presenceTimer !== null) return;
    const elapsed = monotonicNow() - this.lastPresenceSentAt;
    const delay = Math.max(
      0,
      PRESENCE_UPDATE_INTERVAL_MS - elapsed
    );
    this.presenceTimer = setTimeout(() => {
      this.presenceTimer = null;
      void this.flushPresenceUpdate();
    }, delay);
  }

  async flushPresenceUpdate() {
    const channel = this.channel;
    if (!this.connected || !channel || this.presenceInFlight) return;

    const version = this.presenceVersion;
    const presence = this.lastPresence;
    this.presenceInFlight = true;
    this.lastPresenceSentAt = monotonicNow();
    try {
      const status = await channel.track(presence);
      if (status !== "ok") console.error("Could not publish room presence", status);
    } catch (error) {
      console.error("Could not publish room presence", error);
    } finally {
      if (this.channel === channel) {
        this.presenceInFlight = false;
        if (this.presenceVersion !== version) this.schedulePresenceUpdate();
      }
    }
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
    return Object.entries(this.channel.presenceState())
      .filter(([id, states]) => id !== this.localId && states.length > 0)
      .map(([id, states]) => {
        const presence = states[0];
        return { id, ...presence };
      })
      .filter((peer) => peer.n != null)
      .slice(0, MAX_PLAYERS - 1);
  }

  getChatMessages() {
    if (!this.connected) return [];
    return this.chatMessages
      .filter((message) => isValidTimestamp(message.at))
      .map((message) => ({
        id: `local:${message.id}`,
        name: this.lastPresence?.n ?? "",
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

    const presenceMessages = Object.entries(this.channel.presenceState())
      .filter(([id]) => id !== this.localId)
      .flatMap(([, states]) => {
        const presence = states[0];
        if (!presence?.n || !Array.isArray(presence.chat)) return [];
        return presence.chat.flatMap((message) => {
          if (
            typeof message?.id !== "string" ||
            typeof message.text !== "string" ||
            !isValidTimestamp(message.at)
          ) return [];
          return [{
            id: `remote:${presence.n}:${message.id}`,
            name: presence.n,
            text: message.text.slice(0, 80),
            at: message.at,
          }];
        });
      })
      .filter((message, index, messages) =>
        messages.findIndex((candidate) => candidate.id === message.id) === index
      );

    return [...presenceMessages, ...this.receivedChats.values()]
      .filter((message, index, messages) =>
        messages.findIndex((candidate) => candidate.id === message.id) === index
      );
  }
}