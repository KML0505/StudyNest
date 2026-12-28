import { MUSIC_OPTIONS } from "./config.js";

// Music drawer and YouTube TV overlay. DOM only.
const $ = (id) => document.getElementById(id);
export const music = { playing: false };
let video = null;
let volume = 70;
let searchRequest = 0;

const embed = (id, start = 0, controls = true) => {
  const params = new URLSearchParams({
    autoplay: "1",
    controls: controls ? "1" : "0",
    enablejsapi: "1",
    playsinline: "1",
    rel: "0",
    origin: location.origin,
  });
  if (start > 0) params.set("start", String(start));
  return `https://www.youtube.com/embed/${id}?${params}`;
};

// ----- Record player -----
function loadMusic(option) {
  const frame = document.createElement("iframe");
  frame.title = `${option.name} music`;
  frame.src = embed(option.videoId, option.start);
  frame.allow = "autoplay; encrypted-media; fullscreen";
  frame.allowFullscreen = true;
  frame.loading = "lazy";
  const setPlayerVolume = () => {
    frame.contentWindow?.postMessage(JSON.stringify({
      event: "command",
      func: "setVolume",
      args: [volume],
    }), "https://www.youtube.com");
  };
  frame.addEventListener("load", () => {
    setPlayerVolume();
    setTimeout(setPlayerVolume, 800);
  }, { once: true });
  $("music-frame").replaceChildren(frame);
  $("music-status").textContent = `Now playing · ${option.name}`;
  music.playing = true;
}

export function initMusic() {
  MUSIC_OPTIONS.forEach((option, index) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "mix-option";
    b.setAttribute("aria-pressed", "false");
    const number = document.createElement("span");
    number.className = "mix-number";
    number.textContent = `0${index + 1}`;
    const name = document.createElement("span");
    name.className = "mix-name";
    name.textContent = option.name;
    const play = document.createElement("span");
    play.className = "mix-play";
    play.setAttribute("aria-hidden", "true");
    play.textContent = "Play";
    b.append(number, name, play);
    b.onclick = () => {
      document.querySelectorAll(".mix-option").forEach((button) => {
        button.classList.toggle("selected", button === b);
        button.setAttribute("aria-pressed", button === b ? "true" : "false");
      });
      loadMusic(option);
    };
    $("playlists").appendChild(b);
  });
  $("music-volume").addEventListener("input", (event) => {
    volume = Number(event.currentTarget.value);
    $("music-volume-value").value = `${volume}%`;
    const frame = $("music-frame").querySelector("iframe");
    frame?.contentWindow?.postMessage(JSON.stringify({
      event: "command",
      func: "setVolume",
      args: [volume],
    }), "https://www.youtube.com");
  });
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
    const request = ++searchRequest;
    $("tv-results").replaceChildren();
    const apiKey = import.meta.env.VITE_YOUTUBE_API_KEY;
    if (!apiKey) {
      $("tv-status").textContent = "Add a restricted YouTube API key as VITE_YOUTUBE_API_KEY to enable search.";
      return;
    }
    $("tv-status").textContent = "Searching YouTube…";
    const params = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: "5",
      q: query,
      key: apiKey,
    });
    fetch(`https://www.googleapis.com/youtube/v3/search?${params}`)
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message || "YouTube search failed.");
        return result;
      })
      .then((result) => {
        if (request !== searchRequest) return;
        const results = $("tv-results");
        result.items.forEach((item) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "tv-result";
          button.setAttribute("role", "listitem");
          const title = document.createElement("span");
          title.textContent = item.snippet.title;
          const channel = document.createElement("small");
          channel.textContent = item.snippet.channelTitle;
          button.append(title, channel);
          button.onclick = () => {
            video = item.id.videoId;
            $("tv-frame").src = embed(video);
            $("tv").classList.add("has-video");
            results.replaceChildren();
            $("tv-status").textContent = `Playing · ${item.snippet.title}`;
          };
          results.appendChild(button);
        });
        $("tv-status").textContent = result.items.length ? "Choose a video to play on the room screen." : "No videos found. Try another search.";
      })
      .catch((error) => {
        if (request === searchRequest) {
          $("tv-status").textContent = error instanceof Error ? error.message : "YouTube search failed.";
        }
      });
  };
}
export function openTv() {
  $("tv").classList.add("on");
  $("tv").classList.remove("has-video");
  $("tv-frame").src = "about:blank";
  $("tv-results").replaceChildren();
  $("tv-status").textContent = "Search YouTube to play a video on the room screen.";
}
export function closeTv() {
  searchRequest += 1;
  $("tv").classList.remove("on", "placed", "has-video");
  $("tv-frame").src = "about:blank";
  $("tv-results").replaceChildren();
}

/** Pin the video to the on-screen rectangle of the 3D TV (or hide it with null). */
export function placeTv(r) {
  $("tv").classList.toggle("placed", !!r);
  if (!r) return;
  Object.assign($("tv-frame").style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  Object.assign($("tv-bar").style, {
    left: `${r.x + r.w * 0.04}px`,
    top: `${r.y + r.h * 0.04}px`,
    width: `${r.w * 0.92}px`,
    maxHeight: `${r.h * 0.92}px`,
  });
}