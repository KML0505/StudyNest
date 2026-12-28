import * as THREE from "three";

// Renderer, camera, lights and small helpers shared by the whole app.

export const renderer = new THREE.WebGLRenderer({
  canvas: document.getElementById("scene"),
  antialias: true,
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

export const scene = new THREE.Scene();
scene.background = new THREE.Color("#080c12");
scene.fog = new THREE.Fog("#080c12", 24, 42);

// Orthographic camera looking at the room from a corner = isometric look.
export const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);

function resize() {
  const aspect = innerWidth / innerHeight;
  let halfW = 10.5;
  let halfH = halfW / aspect;
  if (halfH < 8) { halfH = 8; halfW = halfH * aspect; } // keep the room in view on wide screens
  Object.assign(camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener("resize", resize);
resize();

// Lights: soft ambient + sun with shadows + a warm desk-lamp glow.
scene.add(new THREE.HemisphereLight("#ffd9d0", "#4a2c3a", 0.7));

const sun = new THREE.DirectionalLight("#ffe2d0", 0.7);
sun.position.set(6, 14, 9);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
sun.shadow.mapSize.set(1024, 1024);
scene.add(sun);

const lampLight = new THREE.PointLight("#ffb866", 1.1, 9);
lampLight.position.set(-4.6, 3, -5);
scene.add(lampLight);

/** Add a shadow-casting box to the scene. */
export function box(w, h, d, color, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.7 })
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

/** Draw centered text on a canvas and return it with its texture (for signs, TV). */
export function textTexture(text, w, h, bg, fg, fontSize) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = Math.round((256 * h) / w);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = fg;
  ctx.font = `700 ${fontSize}px system-ui`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  return { canvas, ctx, texture: new THREE.CanvasTexture(canvas) };
}

/** Flat textured plane (posters, signs). */
export function sign(text, size, bg, fg, fontSize, position, rotationY = 0) {
  const t = textTexture(text, size[0], size[1], bg, fg, fontSize);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(...size),
    new THREE.MeshBasicMaterial({ map: t.texture })
  );
  mesh.position.set(...position);
  mesh.rotation.y = rotationY;
  scene.add(mesh);
  return mesh;
}

/** Rounded box: extruded rounded rectangle with a soft bevel, so edges catch light. */
export function rbox(w, h, d, color, x, y, z, r = 0.05) {
  const b = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const X = (w - 2 * b) / 2, Y = (h - 2 * b) / 2, depth = Math.max(d - 2 * b, 0.001), c = b * 0.6;
  const s = new THREE.Shape();
  s.moveTo(-X + c, -Y); s.lineTo(X - c, -Y); s.quadraticCurveTo(X, -Y, X, -Y + c);
  s.lineTo(X, Y - c);   s.quadraticCurveTo(X, Y, X - c, Y);
  s.lineTo(-X + c, Y);  s.quadraticCurveTo(-X, Y, -X, Y - c);
  s.lineTo(-X, -Y + c); s.quadraticCurveTo(-X, -Y, -X + c, -Y);
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 4 });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.75 }));
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

export function cyl(rTop, rBot, h, color, x, y, z, emissive) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, h, 32),
    new THREE.MeshStandardMaterial({ color, roughness: 0.7, emissive: emissive || "#000", emissiveIntensity: emissive ? 0.6 : 0 })
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

/**
 * Orbit rig: the camera circles `target` at angle theta / elevation phi.
 * Change rig.goal.* and the camera eases there (drag, wheel, TV zoom all use this).
 */
const ISO = { theta: Math.PI / 4, phi: 0.615, zoom: 1 };
export const rig = {
  ...ISO, target: new THREE.Vector3(0, 1.2, 0),
  goal: { ...ISO, target: new THREE.Vector3(0, 1.2, 0) },
};

export function updateCamera(dt) {
  const k = 1 - Math.exp(-6 * dt), g = rig.goal;
  rig.theta += (g.theta - rig.theta) * k;
  rig.phi += (g.phi - rig.phi) * k;
  rig.zoom += (g.zoom - rig.zoom) * k;
  rig.target.lerp(g.target, k);

  const d = 22, c = Math.cos(rig.phi);
  camera.position.set(
    rig.target.x + Math.sin(rig.theta) * c * d,
    rig.target.y + Math.sin(rig.phi) * d,
    rig.target.z + Math.cos(rig.theta) * c * d
  );
  camera.zoom = rig.zoom;
  camera.updateProjectionMatrix();
  camera.lookAt(rig.target);
  camera.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
}