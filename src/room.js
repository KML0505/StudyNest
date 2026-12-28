import * as THREE from "three";
import { scene, box, rbox, cyl, textTexture } from "./scene.js";

// Deep, low-contrast palette with cool blue light instead of warm white surfaces.
const C = {
  wall: "#151d29", wall2: "#1a2635", floor: "#292d31", rug: "#26384a",
  wood: "#4b3a30", white: "#aeb5bc", dark: "#11151b", sofa: "#314458", sofa2: "#26394c",
  cushion: "#46627a", green: "#4e756a", paper: "#d7dce0",
};

export const TV_CENTER = new THREE.Vector3(2.6, 3, -5.9);
export const RECORD_POS = new THREE.Vector3(-2, 0, -5.5);

/** Four slim legs at the corners of a w x d rectangle centred on (x, z). */
function legs(w, d, h, color, x, z, r = 0.04) {
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([i, j]) =>
    cyl(r, r * 0.8, h, color, x + (i * w) / 2, h / 2, z + (j * d) / 2)
  );
}

function shell() {
  rbox(12, 0.3, 12, C.floor, 0, -0.15, 0, 0.04);
  const left = box(0.3, 5, 12, C.wall, -6.15, 2.5, 0);
  const right = box(12.3, 5, 0.3, C.wall2, 0, 2.5, -6.15);
  rbox(5.2, 0.03, 3.6, C.rug, 2.5, 0.015, -0.4, 0.012); // rug under sofa + table
  rbox(12, 0.12, 0.12, C.dark, 0, 0.12, -5.96, 0.02);
  rbox(0.12, 0.12, 12, C.dark, -5.96, 0.12, 0, 0.02);
  return { left, right };
}

function wallDetails() {
  rbox(2.6, 1.25, 0.08, "#0b1018", -5.95, 3.15, 2.6, 0.02).rotation.y = Math.PI / 2;
  const poster = textTexture("KML05", 2.35, 1.05, "#0b1018", "#78cfff", 76);
  poster.ctx.shadowColor = "#78cfff";
  poster.ctx.shadowBlur = 22;
  poster.ctx.fillStyle = "#78cfff";
  poster.ctx.font = "700 76px system-ui";
  poster.ctx.textAlign = "center";
  poster.ctx.textBaseline = "middle";
  poster.ctx.fillText("KML05", poster.canvas.width / 2, poster.canvas.height / 2);
  poster.texture.needsUpdate = true;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 1.05),
    new THREE.MeshBasicMaterial({ map: poster.texture })
  );
  sign.position.set(-5.89, 3.15, 2.6);
  sign.rotation.y = Math.PI / 2;
  scene.add(sign);
}

function desk() {
  rbox(1.7, 0.1, 6.2, C.wood, -5.05, 1.3, -2.5, 0.04);               // top
  rbox(1.6, 1.25, 0.9, C.white, -5.05, 0.62, -5.2, 0.04);            // drawer unit
  [-4.35, -5.75].forEach((x) => cyl(0.04, 0.035, 1.25, C.white, x, 0.62, 0.4)); // far legs

  [-4.2, -3, -1.8, -0.6].forEach((z) => {
    rbox(0.48, 0.035, 0.68, "#c9ccd3", -5.05, 1.37, z, 0.014);        // laptop base
    rbox(0.04, 0.48, 0.68, C.dark, -5.31, 1.63, z, 0.01);             // laptop screen
    rbox(0.62, 0.12, 0.62, C.white, -3.9, 0.91, z, 0.05);             // chair seat
    rbox(0.08, 0.6, 0.6, C.white, -3.6, 1.27, z, 0.04);               // chair back
    cyl(0.05, 0.05, 0.77, C.dark, -3.9, 0.485, z);                    // pedestal
    cyl(0.3, 0.3, 0.04, C.dark, -3.9, 0.04, z);                       // base
  });

  cyl(0.15, 0.15, 0.04, C.dark, -5.05, 1.37, -5.3);                    // desk lamp
  cyl(0.02, 0.02, 0.5, C.dark, -5.05, 1.6, -5.3);
  cyl(0.12, 0.2, 0.25, C.paper, -5.05, 1.9, -5.3, "#ffb866");
}

/** Console + turntable. Returns the spinning vinyl. */
function recordPlayer() {
  const { x, z } = RECORD_POS;
  rbox(2.2, 0.55, 0.9, C.wood, x, 0.5, z, 0.04);
  legs(2, 0.7, 0.22, C.dark, x, z, 0.03);
  rbox(1.1, 0.1, 0.75, C.white, x - 0.2, 0.83, z, 0.03);                // deck
  cyl(0.3, 0.3, 0.04, C.dark, x - 0.35, 0.9, z);                         // platter
  const vinyl = cyl(0.27, 0.27, 0.02, "#111114", x - 0.35, 0.93, z);
  const label = cyl(0.08, 0.08, 0.025, "#b5654f", 0, 0, 0);
  vinyl.add(label);
  rbox(0.5, 0.02, 0.03, "#c9ccd3", x + 0.05, 0.95, z + 0.1, 0.01).rotation.y = 0.5; // tonearm
  rbox(2.2, 0.06, 0.4, C.wood, x, 2.4, z - 0.25, 0.025);               // floating shelf
  [C.green, "#b5654f", "#6f86a8"].forEach((c, i) => rbox(0.1, 0.4, 0.3, c, x - 0.5 + i * 0.12, 2.63, z - 0.25, 0.015));
  return vinyl;
}

function tvWall() {
  rbox(5.2, 0.5, 0.8, C.wood, 2.6, 0.47, -5.5, 0.04);
  legs(5, 0.6, 0.22, C.dark, 2.6, -5.5, 0.03);
  rbox(4.3, 2.5, 0.08, C.dark, 2.6, 3, -5.97, 0.03);                    // thin bezel

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uActive: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uActive;

      void main() {
        float time = uTime * 0.12;
        float ridge = 0.48 + 0.11 * sin(vUv.x * 5.0 + time);
        ridge += 0.035 * sin(vUv.x * 11.0 - time * 0.7);
        float ribbon = exp(-pow((vUv.y - ridge) * 5.0, 2.0));
        float upperRibbon = exp(-pow((vUv.y - ridge - 0.12) * 7.0, 2.0));
        float glow = (ribbon * 0.32 + upperRibbon * 0.12) * uActive;
        vec3 aurora = mix(vec3(0.08, 0.24, 0.20), vec3(0.17, 0.22, 0.34), vUv.x);
        vec3 color = vec3(0.006, 0.009, 0.014) + aurora * glow;
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 2.3), material);
  screen.position.copy(TV_CENTER);
  scene.add(screen);
  return screen;
}

function sofaAndTable() {
  rbox(4.6, 0.4, 1.7, C.sofa, 2.5, 0.45, 1.7, 0.12);                    // seat base
  rbox(4.6, 0.75, 0.4, C.sofa2, 2.5, 0.95, 2.5, 0.12);                  // back
  [0.5, 4.5].forEach((x) => rbox(0.4, 0.65, 1.7, C.sofa2, x, 0.62, 1.7, 0.12)); // arms
  [1.1, 2.5, 3.9].forEach((x) => rbox(1.35, 0.18, 1.2, C.cushion, x, 0.74, 1.5, 0.08)); // cushions
  legs(4.2, 1.3, 0.25, C.dark, 2.5, 1.7, 0.035);

  rbox(1.5, 0.06, 0.9, C.wood, 2.5, 0.5, -0.6, 0.03);                   // coffee table
  legs(1.3, 0.7, 0.5, C.dark, 2.5, -0.6, 0.03);
  cyl(0.1, 0.08, 0.14, C.white, 2.7, 0.6, -0.6);
  const bud = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshStandardMaterial({ color: C.green }));
  bud.position.set(2.7, 0.76, -0.6);
  scene.add(bud);
}

function plant() {
  cyl(0.25, 0.2, 0.45, C.white, 5.4, 0.22, -1.8);
  [[0, 0.85, 0, 0.36], [0.12, 1.15, 0.05, 0.26]].forEach(([dx, y, dz, r]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshStandardMaterial({ color: C.green, roughness: 0.9 }));
    m.position.set(5.4 + dx, y, -1.8 + dz); m.castShadow = true; scene.add(m);
  });
}

/** Builds the room. Returns the pieces main.js needs to animate or click. */
export function buildRoom() {
  const walls = shell();
  wallDetails();
  desk();
  const vinyl = recordPlayer();
  const tvScreen = tvWall();
  sofaAndTable();
  plant();
  return { walls, vinyl, tvScreen };
}