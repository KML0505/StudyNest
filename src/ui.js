import { SHAPES, MAX_PLAYERS } from "./config.js";

// All DOM / HUD code. No three.js in here.
const $ = (id) => document.getElementById(id);
const seenChatMessages = new Set();
const MAX_VISIBLE_CHAT_MESSAGES = 80;

/** Avatar picker. Calls onEnter with the selected play mode and room code. */
export function initPicker(onEnter) {
  let selected = 0;
  const grid = $("shapes");

  SHAPES.forEach((shape, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", `Choose ${shape.name}`);
    btn.setAttribute("aria-pressed", i === 0 ? "true" : "false");
    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.style.background = shape.color;
    swatch.style.cssText += shape.css;
    swatch.setAttribute("aria-hidden", "true");
    const name = document.createElement("span");
    name.textContent = shape.name;
    btn.append(swatch, name);
    btn.onclick = () => {
      selected = i;
      [...grid.children].forEach((el, j) => {
        el.classList.toggle("selected", j === i);
        el.setAttribute("aria-pressed", j === i ? "true" : "false");
      });
    };
    grid.appendChild(btn);
  });
  grid.children[0].classList.add("selected");

  const entryButtons = [
    $("play-solo"),
    $("create-room"),
    $("join-room-form").querySelector("button[type=submit]"),
  ];
  const enter = async (mode) => {
    const name = $("nickname").value.trim().slice(0, 12) || "Guest";
    const status = $("entry-status");
    const roomCode = $("room-code-input").value.trim().toUpperCase();
    status.textContent = mode === "solo" ? "Starting solo room…" : "Connecting…";
    entryButtons.forEach((button) => { button.disabled = true; });
    try {
      const result = await onEnter({ name, shape: selected, mode, roomCode });
      $("intro").hidden = true;
      $("actions").hidden = false;
      if (result?.roomCode) {
        $("active-room-code").textContent = result.roomCode;
        $("room-info").hidden = false;
      } else {
        $("room-info").hidden = true;
      }
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "Could not enter the room.";
    } finally {
      entryButtons.forEach((button) => { button.disabled = false; });
    }
  };
  $("play-solo").onclick = () => enter("solo");
  $("create-room").onclick = () => enter("create");
  $("join-room-form").addEventListener("submit", (event) => {
    event.preventDefault();
    enter("join");
  });
}

/** Walk / Study / Watch TV buttons. */
export function initActions(onAction) {
  document.querySelectorAll("#actions button").forEach((btn) => {
    btn.onclick = () => onAction(btn.dataset.action);
  });
}

export function highlightAction(action) {
  document.querySelectorAll("#actions button").forEach((btn) =>
    btn.classList.toggle("active", btn.dataset.action === action)
  );
}

/** Chat bar for connected custom rooms. */
export function initChat(onSend) {
  const chat = $("chat");
  chat.addEventListener("focusin", () => chat.classList.add("expanded"));
  chat.addEventListener("focusout", (event) => {
    if (!chat.contains(event.relatedTarget)) chat.classList.remove("expanded");
  });
  chat.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("chat-input").value.trim();
    if (text) onSend(text.slice(0, 80));
    $("chat-input").value = "";
  });
}

export function appendChatMessage({ id, name, text, at }) {
  if (!id || seenChatMessages.has(id)) return;
  if (!Number.isFinite(at) || Math.abs(at) > 8.64e15) return;

  const log = $("chat-log");
  const item = document.createElement("article");
  item.className = "chat-message";
  item.dataset.messageId = id;

  const header = document.createElement("div");
  header.className = "chat-message-header";
  const sender = document.createElement("b");
  sender.textContent = name;
  const time = document.createElement("time");
  time.dateTime = new Date(at).toISOString();
  time.textContent = new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  header.append(sender, time);

  const body = document.createElement("p");
  body.textContent = text;
  item.append(header, body);
  log.appendChild(item);
  seenChatMessages.add(id);

  while (log.children.length > MAX_VISIBLE_CHAT_MESSAGES) {
    seenChatMessages.delete(log.firstElementChild.dataset.messageId);
    log.firstElementChild.remove();
  }
  log.scrollTop = log.scrollHeight;
}

export const setChatVisible = (visible) => ($("chat").hidden = !visible);
export const isTyping = () => document.activeElement?.tagName === "INPUT";

/** Top-right "who's here" list. players: [{ name, shape, isMe }] */
export function renderPanel(players, multiplayer = true) {
  const panel = $("panel");
  panel.replaceChildren();
  const heading = document.createElement("b");
  heading.textContent = multiplayer
    ? `In the room · ${players.length}/${MAX_PLAYERS}`
    : "Solo room · 1/1";
  panel.appendChild(heading);

  players.forEach((p) => {
    const row = document.createElement("div");
    row.className = "row";
    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.background = SHAPES[p.shape].color;
    const label = document.createElement("span");
    label.textContent = p.name + (p.isMe ? " (you)" : ""); // textContent: names are untrusted
    row.append(dot, label);
    panel.appendChild(row);
  });

}