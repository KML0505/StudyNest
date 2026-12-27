import { PLAYLISTS } from "./config.js";

// Spotify drawer (record player) + YouTube overlay (TV). DOM only.
const $ = (id) => document.getElementById(id);
export const music = { playing: false };
let video = null;

const spotifyPath = (url) => {
  const m = url.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]+)/);
  return m ? `${m[1]}/${m[2]}` : null;
};
const youtubeId = (s) => (s.match(/(?:v=|youtu\.be\/|embed\/|live\/|shorts\/)([\w-]{11})/) || s.match(/^([\w-]{11})$/))?.[1];
const embed = () => `https://www.youtube.com/embed/${video}?autoplay=1&rel=0`;
const openSearch = (url) => {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.click();
};

// ----- Record player -----
function loadMusic(path) {
  $("music-frame").innerHTML =
    `<iframe src="https://open.spotify.com/embed/${path}?theme=0" width="100%" height="352" frameborder="0" ` +
    `allow="autoplay; clipboard-write; encrypted-media; fullscreen" loading="lazy"></iframe>`;
  $("music-status").textContent = "Now playing from Spotify.";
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
    const query = $("music-url").value.trim();
    if (!query) return;
    const path = spotifyPath(query);
    if (path) {
      loadMusic(path);
      $("music-url").value = "";
      return;
    }
    if (/^https?:\/\//i.test(query)) {
      $("music-status").textContent = "That link isn't a Spotify track, album, playlist, artist, show, or episode.";
      return;
    }
    openSearch(`https://open.spotify.com/search/${encodeURIComponent(query)}`);
    $("music-status").textContent = "Spotify search opened in a new tab. Paste a Spotify link here to play it in the room.";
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
    const query = $("tv-url").value.trim();
    if (!query) return;
    const id = youtubeId(query);
    if (id) {
      video = id;
      $("tv-frame").src = embed();
      $("tv").classList.add("has-video");
      $("tv-status").textContent = "Playing on the room screen.";
      $("tv-url").value = "";
      return;
    }
    if (/^https?:\/\//i.test(query)) {
      $("tv-status").textContent = "That doesn't look like a valid YouTube video link.";
      return;
    }
    openSearch(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`);
    $("tv-status").textContent = "YouTube search opened in a new tab. Paste a video link here to play it on the room screen.";
  };
}
export function openTv() {
  $("tv").classList.add("on");
  $("tv").classList.remove("has-video");
  $("tv-frame").src = "about:blank";
  $("tv-status").textContent = "Search YouTube or paste a video link to watch.";
}
export function closeTv() {
  $("tv").classList.remove("on", "placed", "has-video");
  $("tv-frame").src = "about:blank";
}

/** Pin the video to the on-screen rectangle of the 3D TV (or hide it with null). */
export function placeTv(r) {
  $("tv").classList.toggle("placed", !!r);
  if (!r) return;
  Object.assign($("tv-frame").style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  $("tv-bar").style.top = `${Math.min(r.y + r.h + 14, innerHeight - 62)}px`;
}