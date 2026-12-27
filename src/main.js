import * as THREE from "three";
import { renderer, scene, camera, rig, updateCamera } from "./scene.js";
import { buildRoom, TV_CENTER, RECORD_POS } from "./room.js";
import { Avatar } from "./avatar.js";
import { Network, createRoomCode } from "./multiplayer.js";
import * as media from "./media.js";
import { SEATS, BOUNDS, KEY_DIRS, MAX_PLAYERS, ZOOM, RECORD_RANGE } from "./config.js";
import { initPicker, initActions, initChat, appendChatMessage, highlightAction, renderPanel, setChatVisible, isTyping } from "./ui.js";

const room = buildRoom();
const net = new Network();
media.initMusic();

let me = null;                 // my avatar
let tvMode = false;            // camera zoomed into the TV?
let saved = null;              // camera state to return to
let lastPublish = 0;
const others = new Map();      // peer id -> Avatar
const keys = new Set();

// ---------- Movement ----------

const publish = () => me && net.publish(me.toState());
const clampToRoom = (x, z) => [
  Math.max(BOUNDS.minX, Math.min(BOUNDS.maxX, x)),
  Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, z)),
];

function walkTo(x, z) {
  const [targetX, targetZ] = clampToRoom(x, z);
  if (me.state === "tv") me.leaveSeat(targetX, targetZ);
  else {
    [me.tx, me.tz] = [targetX, targetZ];
    me.state = "walk";
  }
  publish();
  highlightAction("walk");
}

function chooseAction(action) {
  if (!me) return;
  if (action === "walk") {
    if (me.state === "tv") {
      me.leaveSeat();
      publish();
      highlightAction("walk");
      return;
    }
    return walkTo(me.x, me.z);
  }
  const taken = [...others.values()].map((o) => [o.tx, o.tz]);
  const spots = SEATS[action].spots;
  const free = spots.find((s) => !taken.some((t) => Math.hypot(t[0] - s[0], t[1] - s[1]) < 0.5)) ?? spots[0];
  [me.tx, me.tz] = free;
  me.state = action;
  publish();
  highlightAction(action);
}

function sendChat(text) {
  const message = net.sendChat(text, me.name);
  if (!message) return;
  me.message = text;
  me.messageAt = message.at;
  publish();
  appendChatMessage({ ...message, id: `local:${message.id}`, name: me.name });
}

// Held keys → smooth continuous walking, relative to the current camera angle.
function applyKeys(now) {
  if (!me || tvMode || isTyping() || !keys.size) return;
  let f = 0, r = 0;
  keys.forEach((k) => { f += KEY_DIRS[k][0]; r += KEY_DIRS[k][1]; });
  const len = Math.hypot(f, r);
  if (!len) return;
  const s = Math.sin(rig.theta), c = Math.cos(rig.theta);
  const dx = (-s * f + c * r) / len, dz = (-c * f - s * r) / len;
  [me.tx, me.tz] = clampToRoom(me.x + dx * 1.2, me.z + dz * 1.2);
  me.state = "walk";
  if (now - lastPublish > 90) { lastPublish = now; publish(); highlightAction("walk"); }
}

// ---------- TV zoom ----------

function enterTv() {
  if (tvMode) return;
  tvMode = true;
  const g = rig.goal;
  saved = { theta: g.theta, phi: g.phi, zoom: g.zoom, target: g.target.clone() };
  g.theta = Math.round(g.theta / (2 * Math.PI)) * 2 * Math.PI;   // face the TV wall head-on
  g.phi = 0.12;
  const w = camera.right - camera.left, h = camera.top - camera.bottom;
  g.zoom = Math.min((0.86 * w) / 4.1, (0.72 * h) / 2.3);
  g.target.copy(TV_CENTER);
  media.openTv();
}

function exitTv() {
  if (!tvMode) return;
  tvMode = false;
  Object.assign(rig.goal, { theta: saved.theta, phi: saved.phi, zoom: saved.zoom });
  rig.goal.target.copy(saved.target);
  media.closeTv();
}

/** Screen rectangle (px) currently covered by the 3D TV screen. */
function tvRect() {
  const toPx = (v) => [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight];
  const tl = toPx(new THREE.Vector3(TV_CENTER.x - 2.05, TV_CENTER.y + 1.15, TV_CENTER.z).project(camera));
  const br = toPx(new THREE.Vector3(TV_CENTER.x + 2.05, TV_CENTER.y - 1.15, TV_CENTER.z).project(camera));
  return { x: tl[0], y: tl[1], w: br[0] - tl[0], h: br[1] - tl[1] };
}

// ---------- Input ----------

initPicker(async ({ name, shape, mode, roomCode }) => {
  let activeRoomCode = null;
  if (mode !== "solo") {
    activeRoomCode = mode === "create" ? createRoomCode() : roomCode;
    await net.connect(activeRoomCode);
  }
  me = new Avatar({ shape, name, x: 0, z: 3 });
  publish();
  highlightAction("walk");
  return { roomCode: activeRoomCode };
});
initActions(chooseAction);
initChat(sendChat);
media.initTv(exitTv);

const raycaster = new THREE.Raycaster();
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();
const canvas = renderer.domElement;
let press = null;

function onClick(e) {
  if (tvMode) return exitTv();
  raycaster.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 }, camera);
  if (raycaster.intersectObject(room.tvScreen).length) return enterTv();
  if (me && raycaster.ray.intersectPlane(floor, hit)) walkTo(hit.x, hit.z);
}

// Drag = rotate the room, plain click = walk / use the TV.
canvas.addEventListener("pointerdown", (e) => { press = { x: e.clientX, y: e.clientY, dragged: false }; });
addEventListener("pointermove", (e) => {
  if (!press || tvMode) return;
  if (Math.abs(e.clientX - press.x) + Math.abs(e.clientY - press.y) > 6) press.dragged = true;
  if (press.dragged) rig.goal.theta -= e.movementX * 0.007;
});
addEventListener("pointerup", (e) => {
  if (press && !press.dragged && e.target === canvas) onClick(e);
  press = null;
});
canvas.addEventListener("wheel", (e) => {
  if (tvMode) return;
  rig.goal.zoom = Math.max(ZOOM.min, Math.min(ZOOM.max, rig.goal.zoom * (e.deltaY < 0 ? 1.08 : 0.92)));
}, { passive: true });

addEventListener("keydown", (e) => {
  if (e.key === "Escape") return exitTv();
  const k = e.key.toLowerCase();
  if (KEY_DIRS[k] && !isTyping()) keys.add(k);
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => keys.clear());

// ---------- Remote players ----------

function syncRemotes() {
  const remotes = net.getRemotes().slice(0, MAX_PLAYERS - 1);
  const ids = new Set(remotes.map((r) => r.id));
  for (const [id, a] of others) if (!ids.has(id)) { a.dispose(); others.delete(id); }
  for (const r of remotes) {
    let a = others.get(r.id);
    if (!a || a.shape !== r.sh) {
      a?.dispose();
      a = new Avatar({ shape: r.sh | 0, name: r.n, x: r.x, z: r.z });
      others.set(r.id, a);
    }
    a.applyRemote(r);
  }
}

// ---------- Main loop ----------

let lastTime = performance.now();
let lastRoster = "";
let wasLeavingSeat = false;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  room.tvScreen.material.uniforms.uTime.value = now / 1000;
  room.tvScreen.material.uniforms.uActive.value = tvMode ? 1 : 0;

  applyKeys(now);
  syncRemotes();
  for (const message of net.getChatMessages()) appendChatMessage(message);
  updateCamera(dt);

  // Hide whichever back wall the camera is behind, so spinning never blocks the view.
  room.walls.left.visible = camera.position.x > -6;
  room.walls.right.visible = camera.position.z > -6;

  const everyone = me ? [me, ...others.values()] : [];
  for (const a of everyone) { a.update(dt); a.updateLabel(); }
  if (me && wasLeavingSeat && !me.leavingSeat) publish();
  wasLeavingSeat = !!me?.leavingSeat;

  const roster = everyone.map((a) => a.name + a.shape).join("|");
  if (roster !== lastRoster) {
    lastRoster = roster;
    if (me) renderPanel(
      everyone.map((a) => ({ name: a.name, shape: a.shape, isMe: a === me })),
      net.connected
    );
  }
  setChatVisible(net.connected && !tvMode);

  // Record player: spin while music is loaded; offer the button when close.
  room.vinyl.rotation.y += dt * (media.music.playing ? 2.4 : 0);
  media.showRecordButton(!!me && !tvMode && Math.hypot(me.x - RECORD_POS.x, me.z - RECORD_POS.z) < RECORD_RANGE);

  // TV: show the video once the camera has settled on the screen.
  const settled = tvMode && Math.abs(rig.zoom - rig.goal.zoom) < 0.04 * rig.goal.zoom && Math.abs(rig.theta - rig.goal.theta) < 0.03;
  media.placeTv(settled ? tvRect() : null);

  renderer.render(scene, camera);
}
requestAnimationFrame(frame);