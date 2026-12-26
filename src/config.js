// Tweakable numbers, layout data and media presets.

export const MAX_PLAYERS = 4;
export const MOVE_SPEED = 4.2;        // units per second
export const BUBBLE_MS = 7000;        // chat bubble lifetime
export const ZOOM = { min: 0.85, max: 1.5 };
export const RECORD_RANGE = 2.6;      // how close you must be to the record player

/** Walkable floor bounds, inset slightly from the room walls. */
export const BOUNDS = { minX: -5.55, maxX: 5.55, minZ: -5.55, maxZ: 5.55 };

/** Furniture footprints used to keep avatars from walking through room objects. */
export const OBSTACLES = [
  { minX: -5.9, maxX: -4.2, minZ: -5.6, maxZ: 0.7 },
  { minX: -3.1, maxX: -0.9, minZ: -6, maxZ: -5 },
  { minX: 0, maxX: 5.2, minZ: -6, maxZ: -5.05 },
  { minX: 1.72, maxX: 3.28, minZ: -1.08, maxZ: -0.12 },
  { minX: 0.15, maxX: 4.85, minZ: 0.75, maxZ: 2.65, seatState: "tv" },
  { minX: 5.1, maxX: 5.8, minZ: -2.2, maxZ: -1.4 },
];

export const SHAPES = [
  { name: "Blob", color: "#7fd1ae", css: "border-radius:50%" },
  { name: "Cube", color: "#ffd36b", css: "border-radius:6px" },
  { name: "Cone", color: "#b79bff", css: "clip-path:polygon(50% 0,100% 100%,0 100%)" },
  { name: "Bean", color: "#6ec3ff", css: "border-radius:14px" },
];

/** Seats: `y` = sitting height, `face` = look direction. */
export const SEATS = {
  desk: { y: 0.75, face: [-1, 0], spots: [-4.2, -3, -1.8, -0.6].map((z) => [-3.9, z]) },
  tv:   { y: 0.8,  face: [0, -1], spots: [1, 1.9, 2.8, 3.7].map((x) => [x, 1.5]) },
};

/** Key → [forward, right]. Rotated by the camera angle, so WASD follows the view. */
export const KEY_DIRS = {
  w: [1, 0], arrowup: [1, 0], s: [-1, 0], arrowdown: [-1, 0],
  a: [0, -1], arrowleft: [0, -1], d: [0, 1], arrowright: [0, 1],
};

export const PLAYLISTS = [
  { name: "Lofi Beats", id: "37i9dQZF1DWWQRwui0ExPn" },
  { name: "Deep Focus", id: "37i9dQZF1DWZeKCadgRdKQ" },
  { name: "Peaceful Piano", id: "37i9dQZF1DX4sWSpwq3LiO" },
];
export const DEFAULT_VIDEO = "jfKfPfyJRdk"; // a lofi live stream