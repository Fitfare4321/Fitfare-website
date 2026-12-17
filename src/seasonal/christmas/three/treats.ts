import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { noise3, roughen, taperedTube, type Point } from "./kit";

/** Everything that falls out of Santa's sleigh: gifts, chocolate and sweets. */

/** How a treat lies once it has landed: on one of its six sides, or flat with its z axis up. */
type Rest = "box" | "flat" | "round";

interface Recipe {
  build: () => THREE.BufferGeometry;
  /** Roughly half its height when it lies down. */
  reach: number;
  rest: Rest;
  /** How often it turns up. */
  share: number;
}

/** Small pictures printed on paper, side by side in one image. */
const PRINTS = ["plain", "stripes", "dots", "stars", "check", "flakes", "label", "foil"] as const;
type Print = (typeof PRINTS)[number];
const CELL = 256;

function printTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * 4;
  canvas.height = CELL * 2;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    PRINTS.forEach((print, n) => {
      ctx.save();
      ctx.translate((n % 4) * CELL, Math.floor(n / 4) * CELL);
      ctx.beginPath();
      ctx.rect(0, 0, CELL, CELL);
      ctx.clip();
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, CELL, CELL);
      const ink = "rgba(255,255,255,1)";
      if (print !== "plain" && print !== "foil") {
        // The paper's own colour is multiplied in, so the pattern is the bright part
        ctx.fillStyle = print === "label" ? "#fff" : "#cfcfcf";
        ctx.fillRect(0, 0, CELL, CELL);
      }
      ctx.fillStyle = ctx.strokeStyle = ink;
      if (print === "stripes") {
        ctx.lineWidth = 17;
        for (let x = -CELL; x < CELL * 2; x += 46) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + CELL, CELL);
          ctx.stroke();
        }
      } else if (print === "dots") {
        for (let y = 0; y < 7; y++)
          for (let x = 0; x < 7; x++) {
            ctx.beginPath();
            ctx.arc(x * 42 + (y % 2) * 21, y * 42, 9, 0, 7);
            ctx.fill();
          }
      } else if (print === "check") {
        ctx.globalAlpha = 0.5;
        for (let i = 0; i < 5; i++) {
          ctx.fillRect(i * 56, 0, 24, CELL);
          ctx.fillRect(0, i * 56, CELL, 24);
        }
      } else if (print === "stars" || print === "flakes") {
        const arms = print === "stars" ? 5 : 6;
        for (let y = 0; y < 4; y++)
          for (let x = 0; x < 4; x++) {
            ctx.save();
            ctx.translate(x * 70 + (y % 2) * 35 + 10, y * 70 + 22);
            ctx.lineWidth = 4;
            ctx.beginPath();
            for (let a = 0; a < arms * 2; a++) {
              const out = print === "stars" ? (a % 2 ? 7 : 17) : a % 2 ? 2 : 19;
              const angle = (a / (arms * 2)) * Math.PI * 2 - Math.PI / 2;
              ctx.lineTo(Math.cos(angle) * out, Math.sin(angle) * out);
            }
            ctx.closePath();
            ctx.fill();
            if (print === "flakes") ctx.stroke();
            ctx.restore();
          }
      } else if (print === "label") {
        ctx.fillStyle = "#8f1119";
        ctx.fillRect(0, 0, CELL, CELL);
        ctx.strokeStyle = "#f1c465";
        ctx.lineWidth = 5;
        ctx.strokeRect(16, 16, CELL - 32, CELL - 32);
        ctx.fillStyle = "#f6d68c";
        ctx.textAlign = "center";
        ctx.font = "700 34px Georgia, serif";
        ctx.fillText("CHOCOLATE", CELL / 2, 122, 200);
        ctx.font = "italic 26px Georgia, serif";
        ctx.fillText("Merry Christmas", CELL / 2, 164, 190);
      }
      ctx.restore();
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

interface Look {
  color?: number;
  /** Keep the colours the shape already has. */
  isPainted?: boolean;
  roughness?: number;
  metal?: number;
  print?: Print;
  at?: Point;
  turn?: Point;
  scale?: Point;
}

/** Gets a piece ready to be joined with others that look different. */
function piece(source: THREE.BufferGeometry, { color = 0xffffff, isPainted, roughness = 0.5, metal = 0, print = "plain", at, turn, scale }: Look) {
  const geometry = source.index ? source.toNonIndexed() : source.clone();
  const { count } = geometry.attributes.position;
  if (!isPainted) {
    const { r, g, b } = new THREE.Color(color);
    geometry.setAttribute("color", new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => [r, g, b][i % 3]), 3));
  }
  geometry.setAttribute("finish", new THREE.BufferAttribute(Float32Array.from({ length: count * 2 }, (_, i) => (i % 2 ? metal : roughness)), 2));
  const cell = PRINTS.indexOf(print);
  const uv = new Float32Array(count * 2);
  const own = geometry.attributes.uv;
  for (let i = 0; i < count; i++) {
    const [u, v] = own && print !== "plain" ? [own.getX(i), own.getY(i)] : [0.5, 0.5];
    uv[i * 2] = ((cell % 4) + 0.03 + THREE.MathUtils.clamp(u, 0, 1) * 0.94) / 4;
    uv[i * 2 + 1] = 1 - (Math.floor(cell / 4) + 1 - 0.03 - THREE.MathUtils.clamp(v, 0, 1) * 0.94) / 2;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  for (const name of Object.keys(geometry.attributes)) {
    if (!["position", "normal", "uv", "color", "finish"].includes(name)) geometry.deleteAttribute(name);
  }
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...(at ?? [0, 0, 0])),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(turn ?? [0, 0, 0]))),
    new THREE.Vector3(...(scale ?? [1, 1, 1]))
  );
  return geometry.applyMatrix4(matrix);
}

const join = (pieces: THREE.BufferGeometry[]) => {
  const whole = mergeGeometries(pieces) as THREE.BufferGeometry;
  pieces.forEach((part) => part.dispose());
  return whole;
};

/** A loop or tail of satin ribbon: flat, curved, with two sides. */
function ribbon(points: Point[], width: number) {
  const path = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  const positions: number[] = [];
  const steps = 22;
  const centres = path.getPoints(steps);
  for (let i = 0; i < steps; i++) {
    const pinch = (t: number) => width * (0.35 + 0.65 * Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) ** 0.6);
    const [a, b] = [centres[i], centres[i + 1]];
    const [p, q] = [pinch(i / steps) / 2, pinch((i + 1) / steps) / 2];
    const corners = [[a.x, a.y, a.z - p], [a.x, a.y, a.z + p], [b.x, b.y, b.z + q], [b.x, b.y, b.z - q]];
    for (const n of [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]) positions.push(...corners[n]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function gift(paper: number, print: Print, band: number, [w, h, d]: Point) {
  const wrap = { color: paper, print, roughness: 0.3 };
  const satin = { color: band, roughness: 0.24, metal: 0.35 };
  const bow = Math.min(w, d);
  const top = h * 0.56;
  const loop = ribbon([[0, 0, 0], [bow * 0.16, bow * 0.2, 0], [bow * 0.36, bow * 0.22, 0], [bow * 0.38, bow * 0.07, 0], [bow * 0.18, bow * 0.02, 0], [0, 0, 0]], bow * 0.15);
  const tail = ribbon([[0, 0.01, 0], [bow * 0.2, bow * 0.07, 0], [bow * 0.36, 0.012, 0], [bow * 0.52, bow * 0.03, 0]], bow * 0.12);
  return join([
    piece(new RoundedBoxGeometry(w, h, d, 2, 0.018), wrap),
    piece(new RoundedBoxGeometry(w * 1.05, h * 0.24, d * 1.05, 2, 0.014), { ...wrap, at: [0, h * 0.39, 0] }),
    piece(new THREE.BoxGeometry(w * 0.17, h * 1.035, d * 1.065), { ...satin, at: [0, h * 0.004, 0] }),
    piece(new THREE.BoxGeometry(w * 1.065, h * 1.035, d * 0.17), { ...satin, at: [0, h * 0.004, 0] }),
    ...[0.5, 2.1, 3.64, 5.24].map((turn) => piece(loop, { ...satin, at: [0, top - 0.01, 0], turn: [0, turn, 0] })),
    ...[1.25, 4.5].map((turn) => piece(tail, { ...satin, at: [0, top - 0.02, 0], turn: [0, turn, 0] })),
    piece(new THREE.SphereGeometry(bow * 0.075, 12, 10), { ...satin, at: [0, top + bow * 0.02, 0], scale: [1, 0.8, 1] }),
  ]);
}

/** Half unwrapped: squares of chocolate, torn foil, printed paper. */
function chocolateBar(dark: number) {
  const foil = new THREE.BoxGeometry(0.385, 0.15, 0.085, 14, 8, 3);
  const { position } = foil.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const torn = y > 0.05 ? (noise3(x * 30 + 5, 2, z * 30 + 5) - 0.35) * 0.07 : 0;
    const crinkle = (noise3(x * 46 + 3, y * 46 + 3, z * 20 + 9) - 0.5) * 0.018;
    position.setXYZ(i, x + crinkle, y + torn, z + crinkle * Math.sign(z));
  }
  foil.computeVertexNormals();
  const parts = [
    piece(new THREE.BoxGeometry(0.34, 0.5, 0.04), { color: dark, roughness: 0.38, at: [0, 0.16, 0] }),
    piece(foil, { color: 0xf2f4f8, metal: 1, roughness: 0.22, at: [0, 0.02, 0] }),
    piece(new RoundedBoxGeometry(0.375, 0.42, 0.078, 2, 0.012), { print: "label", roughness: 0.34, at: [0, -0.2, 0] }),
  ];
  for (let row = 0; row < 3; row++)
    for (let column = 0; column < 3; column++)
      parts.push(piece(new RoundedBoxGeometry(0.102, 0.102, 0.07, 2, 0.016), { color: dark, roughness: 0.28, at: [(column - 1) * 0.112, 0.345 - row * 0.112, 0] }));
  return join(parts);
}

/** A chocolate in crinkled gold foil, sitting in a paper cup. */
function truffle(foil: number) {
  const ball = new THREE.SphereGeometry(0.17, 30, 22);
  const { position } = ball.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const push = 1 + (Math.abs(noise3(x * 32 + 9, y * 32 + 9, z * 32 + 9) - 0.5) - 0.12) * 0.16;
    position.setXYZ(i, x * push, y * push, z * push);
  }
  ball.computeVertexNormals();
  // Pleated cup
  const positions: number[] = [];
  const pleats = 52;
  const ring = (i: number, isTop: boolean): Point => {
    const a = (i / pleats) * Math.PI * 2;
    const r = (isTop ? 0.205 : 0.128) + (i % 2 ? 0.012 : -0.004);
    return [Math.cos(a) * r, isTop ? -0.02 : -0.17, Math.sin(a) * r];
  };
  for (let i = 0; i < pleats; i++) {
    const [a, b, c, d] = [ring(i, false), ring(i + 1, false), ring(i + 1, true), ring(i, true)];
    for (const corner of [a, b, c, a, c, d, c, b, a, d, c, a]) positions.push(...corner);
  }
  const cup = new THREE.BufferGeometry();
  cup.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  cup.computeVertexNormals();
  return join([
    piece(ball, { color: foil, metal: 1, roughness: 0.24 }),
    piece(cup, { color: 0x4a2413, roughness: 0.7 }),
    piece(new THREE.CircleGeometry(0.13, 24), { color: 0x4a2413, roughness: 0.8, at: [0, -0.168, 0], turn: [Math.PI / 2, 0, 0] }),
    piece(new THREE.CylinderGeometry(0.062, 0.062, 0.006, 20), { color: 0xfff6df, roughness: 0.5, at: [0, 0.172, 0] }),
  ]);
}

/** A rod whose stripes wind round it, with clean edges between the colours. */
function stripedRod(points: Point[], radius: number, colours: number[], turns: number) {
  const path = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  const along = 72;
  const around = colours.length * 3;
  const { tangents, normals, binormals } = path.computeFrenetFrames(along, false);
  const centres = path.getSpacedPoints(along);
  const positions: number[] = [];
  const directions: number[] = [];
  const paints: number[] = [];
  const paint = colours.map((colour) => new THREE.Color(colour));
  const corner = (i: number, j: number) => {
    const a = (j / around) * Math.PI * 2 + (i / along) * turns * Math.PI * 2;
    const out = normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(binormals[i], Math.sin(a));
    const end = Math.min(i, along - i);
    const thick = radius * (end < 3 ? Math.sqrt(1 - ((3 - end) / 3.05) ** 2) : 1);
    return { at: centres[i].clone().addScaledVector(out, thick), out: end < 3 ? out.clone().addScaledVector(tangents[i], (i < 4 ? -1 : 1) * (3 - end) * 0.4).normalize() : out };
  };
  for (let i = 0; i < along; i++)
    for (let j = 0; j < around; j++) {
      const [a, b, c, d] = [corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j)];
      for (const { at, out } of [a, b, c, a, c, d]) {
        positions.push(at.x, at.y, at.z);
        directions.push(out.x, out.y, out.z);
        paint[Math.floor(j / 3)].toArray(paints, paints.length);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(directions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(paints, 3));
  return geometry;
}

const CANE: Point[] = [[0.11, -0.42, 0], [0.11, -0.2, 0], [0.11, 0.05, 0], [0.1, 0.24, 0], [0.02, 0.37, 0], [-0.1, 0.38, 0], [-0.185, 0.28, 0], [-0.2, 0.17, 0]];

function candyCane(colours: number[], band: number) {
  const bow = ribbon([[0, 0, 0], [0.06, 0.07, 0], [0.14, 0.07, 0], [0.145, 0, 0], [0.06, -0.015, 0], [0, 0, 0]], 0.06);
  const satin = { color: band, roughness: 0.28, metal: 0.25 };
  return join([
    piece(stripedRod(CANE, 0.052, colours, 3.6), { isPainted: true, roughness: 0.16 }),
    piece(bow, { ...satin, at: [0.11, 0.0, 0.056], turn: [Math.PI / 2, 0, 0.35] }),
    piece(bow, { ...satin, at: [0.11, 0.0, 0.056], turn: [Math.PI / 2, 0, Math.PI - 0.35] }),
    piece(new THREE.SphereGeometry(0.026, 12, 10), { ...satin, at: [0.11, 0, 0.064] }),
  ]);
}

/** Colours winding out from the middle of a disc, like a peppermint or a lollipop. */
function swirlDisc(radius: number, thick: number, colours: number[], twist: number) {
  const around = colours.length * 4;
  const rings = 16;
  const paint = colours.map((colour) => new THREE.Color(colour));
  const positions: number[] = [];
  const paints: number[] = [];
  // Half a cross-section from the middle of the front, over the rim, to the middle of the back
  const profile = Array.from({ length: rings * 2 + 1 }, (_, i) => {
    const t = Math.abs(i - rings) / rings; // 1 at the middle, 0 at the rim
    const r = radius * (1 - t ** 1.15);
    const height = (thick / 2) * Math.min(1, Math.sqrt(Math.max(0, 1 - (r / radius) ** 7)));
    return { r, z: i < rings ? height : i > rings ? -height : 0 };
  });
  const corner = (i: number, j: number) => {
    const { r, z } = profile[i];
    const a = (j / around) * Math.PI * 2 + (r / radius) ** 0.8 * twist;
    return [Math.cos(a) * r, Math.sin(a) * r, z];
  };
  for (let i = 0; i < rings * 2; i++)
    for (let j = 0; j < around; j++) {
      const [a, b, c, d] = [corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j)];
      for (const at of [c, b, a, d, c, a]) {
        positions.push(...at);
        paint[Math.floor(j / 4)].toArray(paints, paints.length);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(paints, 3));
  geometry.computeVertexNormals();
  // Smooth towards the rim, flat across the front
  const { normal, position } = geometry.attributes;
  const out = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const edge = (Math.hypot(x, y) / radius) ** 5;
    out.set((x / radius) * edge, (y / radius) * edge, Math.sign(z) * (1.02 - edge)).normalize();
    normal.setXYZ(i, out.x, out.y, out.z);
  }
  return geometry;
}

/** A sweet in a twisted wrapper with fanned ends. */
function wrappedSweet(colours: number[]) {
  const striped = stripedRod([[-0.135, 0, 0], [-0.05, 0, 0], [0.05, 0, 0], [0.135, 0, 0]], 0.115, colours, 0.55);
  const fan = new THREE.BufferGeometry();
  const positions: number[] = [];
  const paints: number[] = [];
  const folds = 22;
  const point = (j: number, t: number): Point => {
    const a = (j / folds) * Math.PI * 2;
    const wide = 0.022 + t ** 1.2 * 0.115;
    const crimp = j % 2 ? 1 : 0.62;
    return [0.125 + t * 0.15 + (j % 2 ? 0.01 : 0) * t, Math.cos(a) * wide * crimp, Math.sin(a) * wide * crimp * 0.6];
  };
  for (let j = 0; j < folds; j++)
    for (const [from, to] of [[0, 0.5], [0.5, 1]]) {
      const [a, b, c, d] = [point(j, from), point(j + 1, from), point(j + 1, to), point(j, to)];
      for (const corner of [a, b, c, a, c, d, c, b, a, d, c, a]) {
        positions.push(...corner);
        new THREE.Color(colours[Math.floor(j / 2) % colours.length]).toArray(paints, paints.length);
      }
    }
  fan.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  fan.setAttribute("color", new THREE.Float32BufferAttribute(paints, 3));
  fan.computeVertexNormals();
  const foil = { isPainted: true, roughness: 0.2, metal: 0.25 };
  return join([piece(striped, foil), piece(fan, foil), piece(fan, { ...foil, turn: [0, Math.PI, 0] })]);
}

function lollipop(colours: number[], band: number) {
  const bow = ribbon([[0, 0, 0], [0.05, 0.06, 0], [0.12, 0.06, 0], [0.125, 0, 0], [0.05, -0.012, 0], [0, 0, 0]], 0.05);
  const satin = { color: band, roughness: 0.28, metal: 0.25 };
  return join([
    piece(swirlDisc(0.225, 0.085, colours, 5.2), { isPainted: true, roughness: 0.12, at: [0, 0.2, 0] }),
    piece(taperedTube([[0, 0.02, 0], [0, -0.2, 0], [0, -0.45, 0]], [0.016, 0.016, 0.016], 4, 10), { color: 0xf7f3ea, roughness: 0.6 }),
    piece(bow, { ...satin, at: [0, -0.055, 0.018], turn: [Math.PI / 2, 0, 0.3] }),
    piece(bow, { ...satin, at: [0, -0.055, 0.018], turn: [Math.PI / 2, 0, Math.PI - 0.3] }),
  ]);
}

/** Star-shaped gingerbread with piped icing. */
function gingerbread() {
  const outline = new THREE.Shape();
  const tips = 5;
  for (let i = 0; i < tips * 2; i++) {
    const a = (i / (tips * 2)) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.135 : 0.25;
    if (i) outline.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else outline.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const biscuit = new THREE.ExtrudeGeometry(outline, { depth: 0.035, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.016, bevelSegments: 3 });
  biscuit.translate(0, 0, -0.0175);
  const line = Array.from({ length: tips * 2 + 1 }, (_, i): Point => {
    const a = (i / (tips * 2)) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.112 : 0.205;
    return [Math.cos(a) * r, Math.sin(a) * r, 0.036];
  });
  const icing = roughen(taperedTube(line, [0.0095, 0.0095, 0.0095], 90, 8), 0.0015, 60);
  return join([
    piece(biscuit, { color: 0x9a5526, roughness: 0.85 }),
    piece(icing, { color: 0xfffaf0, roughness: 0.45 }),
    ...[0x1f8a44, 0xc8202b, 0xe8b63a].map((color, i) =>
      piece(new THREE.SphereGeometry(0.022, 14, 10), { color, roughness: 0.15, at: [Math.cos(i * 2.09 + 0.5) * 0.055, Math.sin(i * 2.09 + 0.5) * 0.055, 0.036], scale: [1, 1, 0.7] })
    ),
  ]);
}

const [RED, WHITE, GREEN, GOLD] = [0xc4121d, 0xfffaf2, 0x12713a, 0xe9b03c];

export const RECIPES: Recipe[] = [
  { build: () => gift(0xc01722, "flakes", 0xf3c456, [0.5, 0.42, 0.5]), reach: 0.22, rest: "box", share: 1.3 },
  { build: () => gift(0x14653a, "stars", 0xe33a3a, [0.44, 0.54, 0.44]), reach: 0.26, rest: "box", share: 1.2 },
  { build: () => gift(0x21509f, "dots", 0xf1f4fb, [0.6, 0.32, 0.46]), reach: 0.19, rest: "box", share: 1.2 },
  { build: () => gift(0xe9bb52, "stripes", 0xb3101b, [0.42, 0.4, 0.42]), reach: 0.21, rest: "box", share: 1.1 },
  { build: () => gift(0xf4ecdf, "check", 0xc01722, [0.54, 0.36, 0.54]), reach: 0.2, rest: "box", share: 1.1 },
  { build: () => chocolateBar(0x3b1a0c), reach: 0.04, rest: "flat", share: 2.2 },
  { build: () => chocolateBar(0x6b3717), reach: 0.04, rest: "flat", share: 1.6 },
  { build: () => truffle(0xf0b64a), reach: 0.16, rest: "round", share: 2 },
  { build: () => truffle(0xd8343c), reach: 0.16, rest: "round", share: 1.2 },
  { build: () => candyCane([RED, WHITE], GREEN), reach: 0.05, rest: "flat", share: 2.6 },
  { build: () => candyCane([GREEN, WHITE, RED, WHITE], RED), reach: 0.05, rest: "flat", share: 1.4 },
  { build: () => wrappedSweet([RED, WHITE, RED, WHITE, RED, WHITE]), reach: 0.1, rest: "flat", share: 1.8 },
  { build: () => wrappedSweet([GREEN, GOLD, GREEN, GOLD, GREEN, GOLD]), reach: 0.1, rest: "flat", share: 1.5 },
  { build: () => swirlDisc(0.17, 0.1, [RED, WHITE, RED, WHITE, RED, WHITE, RED, WHITE, RED, WHITE, RED, WHITE], 1.5), reach: 0.05, rest: "flat", share: 1.8 },
  { build: () => lollipop([RED, WHITE, RED, WHITE, RED, WHITE], GOLD), reach: 0.05, rest: "flat", share: 1.5 },
  { build: () => lollipop([0xe8476a, WHITE, 0x2c9c8f, WHITE], RED), reach: 0.05, rest: "flat", share: 1.2 },
  { build: gingerbread, reach: 0.035, rest: "flat", share: 1.2 },
];

const TOTAL_SHARE = RECIPES.reduce((sum, { share }) => sum + share, 0);

/** Any treat, the common ones more often. */
export function pickTreat() {
  let place = Math.random() * TOTAL_SHARE;
  return Math.max(0, RECIPES.findIndex(({ share }) => (place -= share) < 0));
}

export interface Treat {
  kind: number;
  position: THREE.Vector3;
  turn: THREE.Quaternion;
  scale: number;
}

/** One material for every treat: each shape carries its own colours and shine. */
export function treatMaterial() {
  const material = new THREE.MeshPhysicalMaterial({ map: printTexture(), vertexColors: true, clearcoat: 0.35, clearcoatRoughness: 0.2 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 finish; varying vec2 vFinish;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFinish=finish;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFinish;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=vFinish.x;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=vFinish.y;");
  };
  return material;
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Draws any number of treats cheaply: one draw call for each kind. */
export class TreatPictures {
  readonly group = new THREE.Group();
  private meshes: THREE.InstancedMesh[] = [];
  private matrix = new THREE.Matrix4();
  private size = new THREE.Vector3();

  /** `most` is how many of one kind can be shown. Built over a few frames, so the page never stutters. */
  static async create(most: number) {
    const pictures = new TreatPictures();
    const material = treatMaterial();
    for (const { build } of RECIPES) {
      const mesh = new THREE.InstancedMesh(build(), material, most);
      mesh.count = 0;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      pictures.meshes.push(mesh);
      pictures.group.add(mesh);
      await nextFrame();
    }
    return pictures;
  }

  show(treats: Treat[]) {
    this.meshes.forEach((mesh) => (mesh.count = 0));
    for (const { kind, position, turn, scale } of treats) {
      const mesh = this.meshes[kind];
      if (mesh.count >= mesh.instanceMatrix.count) continue;
      mesh.setMatrixAt(mesh.count++, this.matrix.compose(position, turn, this.size.setScalar(scale)));
    }
    this.meshes.forEach((mesh) => {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = mesh.visible;
    });
  }
}
