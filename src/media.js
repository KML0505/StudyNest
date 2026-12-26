import { PLAYLISTS, DEFAULT_VIDEO } from "./config.js";

// Spotify drawer (record player) + YouTube overlay (TV). DOM only.
const $ = (id) => document.getElementById(id);
export const music = { playing: false };
let video = DEFAULT_VIDEO;
let tvOpen = false;

const spotifyPath = (url) => {
  const m = url.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]+)/);
  return m ? `${m[1]}/${m[2]}` : null;
};
const youtubeId = (s) => (s.match(/(?:v=|youtu\.be\/|embed\/|live\/)([\w-]{11})/) || s.match(/^([\w-]{11})$/))?.[1];
const embed = () => `https://www.youtube.com/embed/${video}?autoplay=1&rel=0`;

// ----- Record player -----
function loadMusic(path) {
  $("music-frame").innerHTML =
    `<iframe src="https://open.spotify.com/embed/${path}?theme=0" width="100%" height="352" frameborder="0" ` +
    `allow="autoplay; clipboard-write; encrypted-media; fullscreen" loading="lazy"></iframe>`;
  music.playing = true;
}

export function initMusic() {
  PLAYLISTS.forEach((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = p.name;
    b.onclick = () => loadMusic(`playlist/${p.id}`);
    $("playlists").appendChild(b);
  });
  $("music-form").onsubmit = (e) => {
    e.preventDefault();
    const path = spotifyPath($("music-url").value);
    $("music-url").placeholder = path ? "Paste a Spotify link" : "That isn’t a Spotify link";
    if (path) loadMusic(path);
    $("music-url").value = "";
  };
  $("music-close").onclick = () => $("music").classList.remove("open");
  $("record-btn").onclick = () => $("music").classList.add("open");
}
export const showRecordButton = (on) => ($("record-btn").hidden = !on);

// ----- TV -----
export function initTv(onBack) {
  $("tv-back").onclick = onBack;
  $("tv-bar").onsubmit = (e) => {
    e.preventDefault();
    const id = youtubeId($("tv-url").value);
    if (id) { video = id; if (tvOpen) $("tv-frame").src = embed(); }
    $("tv-url").value = "";
  };
}
export function openTv() { tvOpen = true; $("tv").classList.add("on"); $("tv-frame").src = embed(); }
export function closeTv() { tvOpen = false; $("tv").classList.remove("on", "placed"); $("tv-frame").src = "about:blank"; }

/** Pin the video to the on-screen rectangle of the 3D TV (or hide it with null). */
export function placeTv(r) {
  $("tv").classList.toggle("placed", !!r);
  if (!r) return;
  Object.assign($("tv-frame").style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  $("tv-bar").style.top = `${Math.min(r.y + r.h + 14, innerHeight - 62)}px`;
}