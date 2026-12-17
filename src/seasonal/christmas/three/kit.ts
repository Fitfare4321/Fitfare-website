import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Shared 3D building blocks for Santa and the snowman. */

export type Point = [number, number, number];

export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}

/** Soft studio reflections, so paint, gold and glass look like what they are. */
export function addReflections(renderer: THREE.WebGLRenderer, scene: THREE.Scene, intensity: number) {
  const generator = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = generator.fromScene(room, 0.04);
  scene.environment = target.texture;
  scene.environmentIntensity = intensity;
  room.dispose();
  generator.dispose();
  return () => target.dispose();
}

/**
 * Hands the graphics card back once the canvas has left the page. A canvas that is still there is about to
 * be used again (React re-runs effects during development), and a lost context can't be revived.
 */
export function releaseRenderer(renderer: THREE.WebGLRenderer) {
  renderer.dispose();
  setTimeout(() => {
    if (!renderer.domElement.isConnected) renderer.forceContextLoss();
  }, 500);
}

/** Frees everything a scene holds on the graphics card. */
export function disposeScene(scene: THREE.Object3D) {
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line || object instanceof THREE.Sprite)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
      material.dispose();
    }
  });
}

/** A smooth body through a row of oval rings, e.g. an animal's torso. Follows a path in the x-y plane. */
export function loft(rings: { at: Point; up: number; side: number }[], around = 20, along = 36) {
  const path = new THREE.CatmullRomCurve3(rings.map(({ at }) => new THREE.Vector3(...at)));
  const size = new THREE.CatmullRomCurve3(rings.map(({ up, side }) => new THREE.Vector3(up, side, 0)));
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  for (let i = 0; i <= along; i++) {
    const t = i / along;
    const centre = path.getPoint(t);
    const tangent = path.getTangent(t);
    const radius = size.getPoint(t);
    side.set(0, 0, 1).addScaledVector(tangent, -tangent.z).normalize();
    up.crossVectors(side, tangent).normalize();
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2;
      const [u, s] = [Math.cos(a) * Math.max(0.001, radius.x), Math.sin(a) * Math.max(0.001, radius.y)];
      positions.push(centre.x + up.x * u + side.x * s, centre.y + up.y * u + side.y * s, centre.z + up.z * u + side.z * s);
      uvs.push(t * 4, (j / around) * 2);
      if (i < along && j < around) {
        const a0 = i * (around + 1) + j;
        const b0 = a0 + around + 1;
        index.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A round tube whose thickness changes along the way: legs, antlers, sleeves, a hat. */
export function taperedTube(points: Point[], radii: number[], along = 18, around = 10) {
  const path = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  const geometry = new THREE.TubeGeometry(path, along, 1, around, false);
  const position = geometry.attributes.position;
  const vertex = new THREE.Vector3();
  for (let i = 0; i <= along; i++) {
    const t = i / along;
    const centre = path.getPointAt(t);
    const place = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(place));
    const ease = place - k;
    const radius = radii[k] + (radii[k + 1] - radii[k]) * ease * ease * (3 - 2 * ease);
    for (let j = 0; j <= around; j++) {
      const n = i * (around + 1) + j;
      vertex.fromBufferAttribute(position, n).sub(centre).multiplyScalar(radius).add(centre);
      position.setXYZ(n, vertex.x, vertex.y, vertex.z);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Smooth 3D noise between 0 and 1. */
export function noise3(x: number, y: number, z: number) {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [fx, fy, fz] = [x - ix, y - iy, z - iz].map((t) => t * t * (3 - 2 * t));
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const plane = (k: number) =>
    mix(
      mix(hash(ix, iy, iz + k), hash(ix + 1, iy, iz + k), fx),
      mix(hash(ix, iy + 1, iz + k), hash(ix + 1, iy + 1, iz + k), fx),
      fy
    );
  return mix(plane(0), plane(1), fz);
}

/** Pushes a surface in and out with noise: wool, beards, lumpy snowballs. */
export function roughen(geometry: THREE.BufferGeometry, amount: number, frequency: number, stretch: Point = [1, 1, 1]) {
  geometry.computeVertexNormals();
  const { position, normal } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [a, b, c] = [x * frequency * stretch[0], y * frequency * stretch[1], z * frequency * stretch[2]];
    const push = (noise3(a + 31, b + 17, c + 5) * 0.65 + noise3(a * 2.3, b * 2.3 + 9, c * 2.3) * 0.35 - 0.5) * 2 * amount;
    position.setXYZ(i, x + normal.getX(i) * push, y + normal.getY(i) * push, z + normal.getZ(i) * push);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A round, soft light for glows and dust. */
export function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.18, "rgba(255,255,255,0.62)");
    gradient.addColorStop(0.45, "rgba(255,255,255,0.16)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

/** Fine streaks for fur and wool. */
export function furTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) {
      const tone = Math.floor(70 + Math.random() * 150);
      ctx.strokeStyle = `rgba(${tone},${tone},${tone},0.5)`;
      ctx.lineWidth = 0.6 + Math.random();
      const [x, y] = [Math.random() * 256, Math.random() * 256];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 7 + Math.random() * 12, y + (Math.random() - 0.5) * 6);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}
