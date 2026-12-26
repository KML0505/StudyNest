// Networking layer. main.js only talks to this class.
//
// Supabase Realtime uses Broadcast for chat and Presence for player state.
// If Supabase variables are missing, or initialization fails, the app falls
// back to the Claude artifact room and then to solo mode.

import { createClient } from "@supabase/supabase-js";

const MAX_CHAT_MESSAGES = 20;

export class Network {
  room = null;
  chatMessages = [];
  receivedChats = new Map();
  nextChatId = 0;
  supabase = null;
  channel = null;
  connected = false;
  localId = globalThis.crypto?.randomUUID?.() ??
    `player-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  lastPresence = null;

  async connect() {
    const url = import.meta.env.VITE_SUPABASE_URL;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

    if (url && key) {
      try {
        this.supabase = createClient(url, key, {
          realtime: { params: { eventsPerSecond: 10 } },
        });
        const roomName = import.meta.env.VITE_SUPABASE_ROOM ?? "studynest-room-01";
        this.channel = this.supabase.channel(roomName, {
          config: {
            broadcast: { self: false, ack: true },
            presence: { key: this.localId },
          },
        });

        this.channel.on("broadcast", { event: "chat" }, ({ payload }) => {
          this.addRemoteChat(payload);
        });

        await new Promise((resolve) => {
          let resolved = false;
          const finish = () => {
            if (resolved) return;
            resolved = true;
            resolve();
          };

          this.channel.subscribe((status) => {
            if (status === "SUBSCRIBED") {
              this.connected = true;
              if (this.lastPresence) this.channel.track(this.lastPresence);
              finish();
            } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
              this.connected = false;
              finish();
            }
          });

          setTimeout(finish, 8000);
        });

        if (this.connected) return true;
        this.channel.unsubscribe();
        this.channel = null;
        this.supabase = null;
      } catch (error) {
        console.error("Could not connect to Supabase Realtime", error);
        this.channel = null;
        this.supabase = null;
      }
    }

    // Preserve the Claude artifact room behavior when used in an artifact.
    try {
      this.room = (await window.claude?.use("room")) ?? null;
      this.room?.onPeers(() => {});
    } catch {
      this.room = null;
    }
    return this.room !== null;
  }

  publish(state) {
    this.lastPresence = { ...state, chat: this.chatMessages };
    if (this.connected && this.channel) {
      this.channel.track(this.lastPresence).catch((error) => {
        console.error("Could not publish room presence", error);
      });
    }
    this.room?.presence({ ...state, chat: this.chatMessages }).catch((error) => {
      console.error("Could not publish room presence", error);
    });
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
      }).catch((error) => {
        console.error("Could not send room chat", error);
      });
    }
    return message;
  }

  getRemotes() {
    if (this.connected && this.channel) {
      return Object.entries(this.channel.presenceState())
        .filter(([id, states]) => id !== this.localId && states.length > 0)
        .map(([id, states]) => {
          const presence = states[0];
          return { id, ...presence };
        })
        .filter((peer) => peer.n != null)
        .slice(0, 3);
    }
    if (!this.room) return [];
    return this.room
      .peers()
      .filter((p) => !p.isMe && p.presence && p.presence.n != null)
      .sort((a, b) => (a.peer < b.peer ? -1 : 1)) // same order for everyone
      .map((p) => ({ id: p.peer, ...p.presence }));
  }

  getChatMessages() {
    if (this.connected) return this.chatMessages
      .filter((message) => Number.isFinite(message.at))
      .map((message) => ({
        id: `local:${message.id}`,
        name: this.lastPresence?.n ?? "",
        text: message.text,
        at: message.at,
      }))
      .concat(this.remoteChatMessages())
      .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
      .slice(-MAX_CHAT_MESSAGES);

    if (!this.room) return [];
    return this.room.peers()
      .filter((peer) => !peer.isMe && peer.presence?.n != null)
      .flatMap((peer) => {
        const messages = Array.isArray(peer.presence.chat) ? peer.presence.chat : [];
        return messages.flatMap((message) => {
          if (
            typeof message?.id !== "string" ||
            typeof message.text !== "string" ||
            !Number.isFinite(message.at) ||
            Math.abs(message.at) > 8.64e15
          ) return [];
          return [{
            id: `${peer.peer}:${message.id}`,
            name: peer.presence.n,
            text: message.text.slice(0, 80),
            at: message.at,
          }];
        });
      })
      .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  }

  addRemoteChat(payload) {
    if (
      typeof payload?.id !== "string" ||
      typeof payload.text !== "string" ||
      !Number.isFinite(payload.at) ||
      Math.abs(payload.at) > 8.64e15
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
            !Number.isFinite(message.at) ||
            Math.abs(message.at) > 8.64e15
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