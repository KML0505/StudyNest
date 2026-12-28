import * as THREE from "three";
import { scene, camera } from "./scene.js";
import { SHAPES, SEATS, MOVE_SPEED, BUBBLE_MS, BOUNDS, OBSTACLES } from "./config.js";

const COLLISION_RADIUS = 0.18;
const SEAT_APPROACH_RADIUS = 1.5;

function isBlocked(x, z, state, targetX, targetZ, currentX, currentZ) {
  if (
    x < BOUNDS.minX + COLLISION_RADIUS || x > BOUNDS.maxX - COLLISION_RADIUS ||
    z < BOUNDS.minZ + COLLISION_RADIUS || z > BOUNDS.maxZ - COLLISION_RADIUS
  ) return true;

  return OBSTACLES.some((o) => {
    const targetIsSeat = o.seatState === state && targetX > o.minX && targetX < o.maxX &&
      targetZ > o.minZ && targetZ < o.maxZ && Math.hypot(targetX - x, targetZ - z) < SEAT_APPROACH_RADIUS;
    if (targetIsSeat) return false;
    const minX = o.minX - COLLISION_RADIUS, maxX = o.maxX + COLLISION_RADIUS;
    const minZ = o.minZ - COLLISION_RADIUS, maxZ = o.maxZ + COLLISION_RADIUS;
    const depth = (px, pz) => px > minX && px < maxX && pz > minZ && pz < maxZ
      ? Math.min(px - minX, maxX - px, pz - minZ, maxZ - pz)
      : 0;
    const currentDepth = depth(currentX, currentZ);
    const nextDepth = depth(x, z);
    if (currentDepth > 0) return nextDepth >= currentDepth;
    return nextDepth > 0;
  });
}

// One entry per SHAPES entry: geometry, body height, and where the eyes sit (y, z).
const BODIES = [
  { geo: () => new THREE.SphereGeometry(0.45, 24, 16),         height: 0.9, eye: [0.5, 0.4] },
  { geo: () => new THREE.BoxGeometry(0.8, 0.8, 0.8),           height: 0.8, eye: [0.5, 0.4] },
  { geo: () => new THREE.ConeGeometry(0.5, 1, 24),             height: 1.0, eye: [0.4, 0.28] },
  { geo: () => new THREE.CylinderGeometry(0.38, 0.38, 0.9, 24), height: 0.9, eye: [0.55, 0.36] },
];

const labelsRoot = document.getElementById("labels");
const tmp = new THREE.Vector3();

export class Avatar {
  constructor({ shape, name, x, z }) {
    this.shape = shape;
    this.name = name;
    this.x = this.tx = x;          // current position / target position
    this.z = this.tz = z;
    this.state = "walk";           // "walk" | "desk" | "tv"
    this.message = null;
    this.messageAt = 0;
    this.moving = false;
    this.leavingSeat = false;
    this.exitTarget = null;
    this.speed = 0;
    this.heading = 0;
    this.phase = Math.random() * 6; // desynchronises idle bobbing
    this.idleSince = performance.now();
    this.lastState = this.state;
    this.sleepy = false;

    this.#buildMesh();
    this.#buildLabel();
  }

  #buildMesh() {
    const body = BODIES[this.shape];
    this.height = body.height;

    this.group = new THREE.Group();
    this.eyes = [];
    this.body = new THREE.Mesh(
      body.geo(),
      new THREE.MeshStandardMaterial({ color: SHAPES[this.shape].color, roughness: 0.6 })
    );
    this.body.position.y = body.height / 2;
    this.body.castShadow = true;
    this.group.add(this.body);

    [-0.15, 0.15].forEach((x) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: "#111" }));
      eye.position.set(x, body.eye[0], body.eye[1]);
      this.group.add(eye);
      this.eyes.push(eye);
    });

    this.group.position.set(this.x, 0, this.z);
    scene.add(this.group);
  }

  #buildLabel() {
    this.label = document.createElement("div");
    this.label.className = "label";
    this.label.innerHTML = '<div class="bubble"></div><div class="name"></div>';
    this.bubbleEl = this.label.firstChild;
    this.nameEl = this.label.lastChild;
    labelsRoot.appendChild(this.label);
  }

  /** Ease toward the target: accelerate, glide to a stop, turn smoothly, sit when seated. */
  update(dt) {
    const now = performance.now();
    if (this.lastState !== this.state) {
      this.lastState = this.state;
      this.idleSince = now;
    }
    const dx = this.tx - this.x, dz = this.tz - this.z, dist = Math.hypot(dx, dz);
    const seat = SEATS[this.state];

    const want = dist > 0.03 ? Math.min(MOVE_SPEED, dist * 5) : 0;
    this.speed += (want - this.speed) * (1 - Math.exp(-9 * dt));
    const beforeX = this.x, beforeZ = this.z;
    if (dist > 0.03) {
      const s = Math.min(dist, this.speed * dt);
      const nextX = this.x + (dx / dist) * s;
      const nextZ = this.z + (dz / dist) * s;
      if (!isBlocked(nextX, nextZ, this.state, this.tx, this.tz, this.x, this.z)) {
        this.x = nextX;
        this.z = nextZ;
      } else {
        if (!isBlocked(nextX, this.z, this.state, this.tx, this.tz, this.x, this.z)) this.x = nextX;
        if (!isBlocked(this.x, nextZ, this.state, this.tx, this.tz, this.x, this.z)) this.z = nextZ;
      }
    } else { this.x = this.tx; this.z = this.tz; }
    this.moving = Math.hypot(this.x - beforeX, this.z - beforeZ) > 0.001;
    if (this.moving) this.idleSince = now;
    else if (dist > 0.03) {
      this.tx = this.x;
      this.tz = this.z;
      this.speed = 0;
    }
    this.sleepy = !this.moving && now - this.idleSince >= 180_000;

    const sofa = OBSTACLES.find((o) => o.seatState === "tv");
    if (this.leavingSeat) {
      const clearOfSofa = this.x <= sofa.minX - COLLISION_RADIUS || this.x >= sofa.maxX + COLLISION_RADIUS ||
        this.z <= sofa.minZ - COLLISION_RADIUS || this.z >= sofa.maxZ + COLLISION_RADIUS;
      if (clearOfSofa) {
        this.leavingSeat = false;
        if (this.exitTarget) [this.tx, this.tz] = this.exitTarget;
        this.exitTarget = null;
      }
    }

    const aim = this.moving ? Math.atan2(dx, dz) : seat ? Math.atan2(seat.face[0], seat.face[1]) : this.heading;
    const diff = Math.atan2(Math.sin(aim - this.heading), Math.cos(aim - this.heading));
    this.heading += diff * (1 - Math.exp(-12 * dt));
    this.group.rotation.y = this.heading;

    const targetY = this.leavingSeat ? SEATS.tv.y : !this.moving && seat ? seat.y : 0;
    const y = this.group.position.y + (targetY - this.group.position.y) * (1 - Math.exp(-10 * dt));
    this.group.position.set(this.x, y, this.z);

    // Soft hop + forward lean while walking, slow breathing at rest.
    const t = now / 1000 + this.phase;
    const hop = this.moving ? Math.abs(Math.sin(t * 9)) * 0.05 * Math.min(1, this.speed / 2) : 0;
    this.body.position.y = this.height / 2 + hop;
    this.body.rotation.x = this.moving ? Math.min(0.14, this.speed * 0.035) : this.sleepy ? 0.1 + Math.sin(t * 1.1) * 0.07 : 0;
    this.body.scale.y = 1 + Math.sin(t * 2) * 0.02;
    this.eyes.forEach((eye) => {
      eye.scale.y = this.sleepy ? 0.18 + (Math.sin(t * 1.1) + 1) * 0.08 : 1;
    });
  }

  leaveSeat(targetX, targetZ) {
    const sofa = OBSTACLES.find((o) => o.seatState === "tv");
    this.state = "walk";
    this.leavingSeat = true;
    this.exitTarget = targetX == null ? null : [targetX, targetZ];
    this.tx = this.x;
    this.tz = sofa.minZ - COLLISION_RADIUS - 0.1;
  }

  /** Keep the HTML name tag / chat bubble on top of the avatar's head. */
  updateLabel() {
    tmp.set(this.x, this.group.position.y + this.height + 0.35, this.z).project(camera);
    this.label.style.left = `${(tmp.x * 0.5 + 0.5) * innerWidth}px`;
    this.label.style.top = `${(-tmp.y * 0.5 + 0.5) * innerHeight}px`;

    if (this.nameEl.textContent !== this.name) this.nameEl.textContent = this.name;

    const showBubble = this.message && Date.now() - this.messageAt < BUBBLE_MS;
    this.bubbleEl.style.display = showBubble ? "block" : "none";
    if (showBubble && this.bubbleEl.textContent !== this.message) this.bubbleEl.textContent = this.message;
  }

  /** Apply state received from another player. */
  applyRemote(s) {
    if (this.state === "tv" && s.st === "walk") this.leavingSeat = true;
    this.tx = s.x;
    this.tz = s.z;
    this.state = s.st;
    this.name = s.n;
    this.message = s.m;
    this.messageAt = s.mt;
  }

  /** State we send to other players. */
  toState() {
    return {
      x: +this.tx.toFixed(2), z: +this.tz.toFixed(2),
      st: this.state, n: this.name, sh: this.shape,
      m: this.message || null, mt: this.messageAt || 0,
    };
  }

  dispose() {
    scene.remove(this.group);
    this.label.remove();
  }
}