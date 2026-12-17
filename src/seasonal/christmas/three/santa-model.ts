import * as THREE from "three";
import { furTexture, glowTexture, loft, roughen, taperedTube, type Point } from "./kit";
import { furMaterial, furOf } from "./fur";
import { createSantaMan } from "./santa-man";
import { RECIPES, treatMaterial } from "./treats";

/** Santa, his sleigh and his reindeer, built from code. Everything faces +x. */

type Place = { at?: Point; turn?: Point; scale?: Point };

function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, { at, turn, scale }: Place = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  if (at) mesh.position.set(...at);
  if (turn) mesh.rotation.set(...turn);
  if (scale) mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const group = (parent: THREE.Object3D, ...at: Point) => {
  const created = new THREE.Group();
  created.position.set(...at);
  parent.add(created);
  return created;
};

export function createMaterials() {
  const fur = furTexture();
  const standard = (color: number, roughness: number, more: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...more });
  return {
    coat: standard(0xffffff, 0.82, { vertexColors: true, bumpMap: fur, bumpScale: 1.4 }),
    antler: standard(0xb99a72, 0.6, { bumpMap: fur, bumpScale: 0.8 }),
    hoof: standard(0x1d1512, 0.45),
    eye: standard(0x0a0706, 0.08),
    nose: standard(0x241a17, 0.35),
    redNose: standard(0xff2a1a, 0.25, { emissive: 0xff0800, emissiveIntensity: 1.1 }),
    lacquer: new THREE.MeshPhysicalMaterial({ color: 0x9c0b14, roughness: 0.55, specularIntensity: 0.22, envMapIntensity: 0.9, side: THREE.DoubleSide }),
    inside: standard(0x3c0a0c, 0.85, { side: THREE.DoubleSide }),
    gold: standard(0xf0b64a, 0.24, { metalness: 1 }),
    wool: standard(0xf6f3ee, 0.95, { bumpMap: fur, bumpScale: 1.6 }),
    pelt: furMaterial({ color: 0xffffff, length: 0.02, density: 130, comb: [-0.9, -0.3, 0], curl: 0.3, roots: 0.62, vertexColors: true }),
    mane: furMaterial({ color: 0xe9d8bd, length: 0.075, density: 70, comb: [-0.25, -0.7, 0], curl: 0.6, roots: 0.45 }),
    tailFur: furMaterial({ color: 0xffffff, length: 0.04, density: 90, comb: [-0.5, 0.2, 0], curl: 0.5 }),
    shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    sack: standard(0x6b4a2c, 0.92, { bumpMap: fur, bumpScale: 1.6 }),
    strap: standard(0x8e1218, 0.5),
    rein: new THREE.LineBasicMaterial({ color: 0xd2a05a }),
  };
}
export type Materials = ReturnType<typeof createMaterials>;

const mixColours = (geometry: THREE.BufferGeometry, pick: (x: number, y: number, normalY: number) => THREE.Color) => {
  const { position, normal } = geometry.attributes;
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) pick(position.getX(i), position.getY(i), normal.getY(i)).toArray(colours, i * 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  return geometry;
};

const BROWN = new THREE.Color(0x6f452a);
const DARK = new THREE.Color(0x45291a);
const CREAM = new THREE.Color(0xd9c3a5);

export interface Reindeer {
  root: THREE.Group;
  /** Where the reins are tied on. */
  collar: THREE.Object3D;
  run: (phase: number) => void;
}

export function createReindeer(m: Materials, hasRedNose = false): Reindeer {
  const root = new THREE.Group();
  const body = group(root, 0, 0, 0);
  const torso = loft(
    [
      { at: [-0.56, 0.04, 0], up: 0.02, side: 0.02 },
      { at: [-0.5, 0.03, 0], up: 0.13, side: 0.11 },
      { at: [-0.3, 0.02, 0], up: 0.205, side: 0.165 },
      { at: [-0.02, -0.01, 0], up: 0.2, side: 0.175 },
      { at: [0.25, 0.0, 0], up: 0.225, side: 0.17 },
      { at: [0.42, 0.1, 0], up: 0.19, side: 0.135 },
      { at: [0.54, 0.28, 0], up: 0.135, side: 0.1 },
      { at: [0.63, 0.46, 0], up: 0.105, side: 0.082 },
      { at: [0.7, 0.6, 0], up: 0.09, side: 0.075 },
      { at: [0.73, 0.66, 0], up: 0.02, side: 0.02 },
    ],
    24,
    48
  );
  mixColours(torso, (x, _y, up) => {
    const pale = THREE.MathUtils.smoothstep(-up, 0.25, 0.95) * 0.75 + THREE.MathUtils.smoothstep(x, 0.3, 0.6) * 0.55;
    return BROWN.clone().lerp(DARK, Math.max(0, up) * 0.5).lerp(CREAM, Math.min(0.9, pale));
  });
  add(body, torso, m.coat);
  body.add(furOf(torso, m.pelt, 7));
  // Shaggy pale ruff under the neck
  const ruff = taperedTube([[0.4, -0.03, 0], [0.53, 0.1, 0], [0.62, 0.28, 0], [0.69, 0.44, 0]], [0.05, 0.1, 0.085, 0.04], 22, 18);
  add(body, ruff, m.wool);
  body.add(furOf(ruff, m.mane, 12));

  const head = group(body, 0.7, 0.63, 0);
  const skull = loft([
    { at: [-0.1, 0.0, 0], up: 0.02, side: 0.02 },
    { at: [-0.05, 0.02, 0], up: 0.085, side: 0.075 },
    { at: [0.06, 0.015, 0], up: 0.098, side: 0.083 },
    { at: [0.17, -0.03, 0], up: 0.07, side: 0.058 },
    { at: [0.28, -0.08, 0], up: 0.054, side: 0.05 },
    { at: [0.345, -0.105, 0], up: 0.05, side: 0.048 },
    { at: [0.385, -0.12, 0], up: 0.008, side: 0.008 },
  ]);
  mixColours(skull, (x, _y, up) => BROWN.clone().lerp(DARK, 0.25).lerp(CREAM, THREE.MathUtils.smoothstep(x, 0.2, 0.34) * 0.6 + Math.max(0, -up) * 0.4));
  add(head, skull, m.coat);
  head.add(furOf(skull, m.pelt, 5));
  add(head, new THREE.SphereGeometry(hasRedNose ? 0.047 : 0.034, 16, 12), hasRedNose ? m.redNose : m.nose, { at: [0.375, -0.09, 0], scale: [0.9, 0.85, 1] });
  if (hasRedNose) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff2a12, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 }));
    glow.position.set(0.38, -0.09, 0);
    glow.scale.setScalar(0.5);
    head.add(glow);
  }
  for (const side of [-1, 1]) {
    add(head, new THREE.SphereGeometry(0.019, 12, 10), m.eye, { at: [0.1, 0.05, side * 0.073] });
    add(head, new THREE.SphereGeometry(0.0045, 8, 6), m.shine, { at: [0.107, 0.06, side * 0.089] });
    const ear = loft([
      { at: [0, 0, 0], up: 0.012, side: 0.014 },
      { at: [-0.03, 0.06, 0], up: 0.018, side: 0.036 },
      { at: [-0.06, 0.13, 0], up: 0.012, side: 0.026 },
      { at: [-0.08, 0.17, 0], up: 0.002, side: 0.003 },
    ], 10, 12);
    add(head, mixColours(ear, () => BROWN), m.coat, { at: [-0.03, 0.06, side * 0.065], turn: [side * 0.95, 0, 0] });
    const s = side;
    add(head, taperedTube([[0, 0.08, s * 0.035], [-0.1, 0.26, s * 0.12], [-0.13, 0.46, s * 0.21], [-0.03, 0.66, s * 0.24], [0.08, 0.78, s * 0.2]], [0.022, 0.019, 0.016, 0.012, 0.004]), m.antler);
    add(head, taperedTube([[-0.02, 0.13, s * 0.06], [0.08, 0.22, s * 0.08], [0.15, 0.33, s * 0.07]], [0.015, 0.011, 0.003], 10), m.antler);
    add(head, taperedTube([[-0.12, 0.36, s * 0.17], [-0.02, 0.45, s * 0.17], [0.06, 0.57, s * 0.15]], [0.014, 0.01, 0.003], 10), m.antler);
    add(head, taperedTube([[-0.12, 0.5, s * 0.22], [-0.2, 0.62, s * 0.25], [-0.2, 0.74, s * 0.24]], [0.013, 0.009, 0.003], 10), m.antler);
  }

  const tailShape = roughen(new THREE.SphereGeometry(0.075, 20, 16), 0.012, 18);
  const tail = add(body, tailShape, m.wool, { at: [-0.57, 0.13, 0], turn: [0, 0, 0.7], scale: [0.7, 1.15, 0.6] });
  tail.add(furOf(tailShape, m.tailFur, 9));

  // Harness with little bells
  add(body, new THREE.TorusGeometry(1, 0.085, 8, 36), m.strap, { at: [-0.02, -0.01, 0], turn: [0, Math.PI / 2, 0], scale: [0.182, 0.208, 0.3] });
  add(body, new THREE.TorusGeometry(1, 0.1, 8, 36), m.strap, { at: [0.43, 0.12, 0], turn: [-0.75, Math.PI / 2, 0], scale: [0.145, 0.197, 0.25] });
  for (let i = -3; i <= 3; i++) {
    const a = (i / 3) * 1.15;
    add(body, new THREE.SphereGeometry(0.023, 10, 8), m.gold, { at: [0.5 + Math.cos(a) * 0.075, 0.1 - Math.cos(a) * 0.14, Math.sin(a) * 0.15] });
  }
  const collar = group(body, 0.1, 0.12, 0);

  const legs = [
    { at: [0.27, -0.1, 0.085], front: true, offset: 0 },
    { at: [0.27, -0.1, -0.085], front: true, offset: 0.55 },
    { at: [-0.36, -0.04, 0.09], front: false, offset: 2.7 },
    { at: [-0.36, -0.04, -0.09], front: false, offset: 3.2 },
  ].map(({ at, front, offset }) => {
    const hip = group(body, ...(at as Point));
    const thigh = front
      ? taperedTube([[0, 0.06, 0], [0, -0.1, 0], [0.005, -0.3, 0]], [0.085, 0.066, 0.036], 18, 20)
      : taperedTube([[0, 0.06, 0], [0.03, -0.1, 0], [-0.03, -0.3, 0]], [0.12, 0.09, 0.037], 18, 20);
    add(hip, mixColours(thigh, (_x, y) => BROWN.clone().lerp(DARK, THREE.MathUtils.smoothstep(-y, 0.05, 0.3) * 0.6)), m.coat);
    const knee = group(hip, front ? 0.005 : -0.03, -0.29, 0);
    const shin = taperedTube([[0, 0.02, 0], [0, -0.15, 0], [0, -0.3, 0]], [0.036, 0.024, 0.027], 14, 16);
    add(knee, mixColours(shin, (_x, y) => DARK.clone().lerp(CREAM, THREE.MathUtils.smoothstep(-y, 0.18, 0.26) * 0.5)), m.coat);
    add(knee, new THREE.CylinderGeometry(0.026, 0.038, 0.06, 10), m.hoof, { at: [0.008, -0.325, 0] });
    return { hip, knee, front, offset };
  });

  return {
    root,
    collar,
    run: (phase) => {
      for (const { hip, knee, front, offset } of legs) {
        const p = phase - offset;
        hip.rotation.z = Math.sin(p) * 0.78 + (front ? 0.32 : -0.22);
        const bend = Math.max(0, Math.sin(p + 1.9)) * 1.25 + 0.16;
        knee.rotation.z = front ? -bend : bend * -0.75;
      }
      body.position.y = Math.sin(phase - 0.6) * 0.055;
      body.rotation.z = Math.sin(phase + 0.5) * 0.065;
      head.rotation.z = -Math.sin(phase + 0.2) * 0.09;
    },
  };
}

export interface Sleigh {
  root: THREE.Group;
  /** Where the reins and dust come from. */
  hand: THREE.Object3D;
  tail: THREE.Object3D;
  /** `towards` turns Santa to the viewer, -1 to 1; `laugh` is 0 to 1. */
  live: (seconds: number, towards: number, laugh: number) => void;
}

export function createSleigh(m: Materials): Sleigh {
  const root = new THREE.Group();
  const width = 0.94;

  // Side panels: a classic swan-neck outline
  const side = new THREE.Shape();
  side.moveTo(-1.12, 1.12);
  side.bezierCurveTo(-1.2, 0.8, -1.1, 0.3, -0.82, 0.08);
  side.bezierCurveTo(-0.6, -0.04, 0.3, -0.04, 0.55, 0.02);
  side.bezierCurveTo(0.92, 0.1, 1.05, 0.42, 1.06, 0.78);
  side.bezierCurveTo(1.07, 0.95, 0.98, 1.04, 0.88, 0.98);
  side.bezierCurveTo(0.84, 0.72, 0.62, 0.52, 0.28, 0.5);
  side.bezierCurveTo(-0.15, 0.5, -0.42, 0.62, -0.62, 0.9);
  side.bezierCurveTo(-0.76, 1.1, -0.98, 1.2, -1.12, 1.12);
  const panel = new THREE.ExtrudeGeometry(side, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3, curveSegments: 28 });
  const rim = side.getPoints(26).map((p) => new THREE.Vector3(p.x, p.y, 0));
  const rimPath = new THREE.CatmullRomCurve3(rim, true);
  for (const z of [-1, 1]) {
    add(root, panel, m.lacquer, { at: [0, 0, (z * width) / 2 - 0.025] });
    add(root, new THREE.TubeGeometry(rimPath, 150, 0.024, 8, true), m.gold, { at: [0, 0, z * (width / 2 + 0.035)] });
    // Gold scrollwork
    const scroll = (points: Point[], thick: number[]) => add(root, taperedTube(points, thick, 40, 8), m.gold, { at: [0, 0, z * (width / 2 + 0.045)] });
    const spiral = (cx: number, cy: number, size: number, from: number, turns: number): Point[] =>
      Array.from({ length: 16 }, (_, i) => {
        const t = i / 15;
        const a = from + t * turns * Math.PI * 2;
        return [cx + Math.cos(a) * size * (1 - t * 0.82), cy + Math.sin(a) * size * (1 - t * 0.82), 0];
      });
    scroll(spiral(-0.72, 0.55, 0.23, 4.4, -1.35), [0.008, 0.016, 0.014, 0.006]);
    scroll(spiral(0.62, 0.3, 0.17, 4.9, 1.3), [0.008, 0.015, 0.012, 0.006]);
    scroll([[-0.62, 0.32, 0], [-0.3, 0.16, 0], [0.05, 0.28, 0], [0.46, 0.15, 0]], [0.006, 0.016, 0.016, 0.006]);

    const runner: Point[] = [[-1.25, -0.32, 0], [-0.7, -0.36, 0], [0.2, -0.36, 0], [0.95, -0.34, 0], [1.32, -0.18, 0], [1.46, 0.12, 0], [1.34, 0.4, 0], [1.13, 0.38, 0], [1.13, 0.2, 0]];
    add(root, taperedTube(runner, [0.02, 0.032, 0.032, 0.032, 0.03, 0.026, 0.014], 90, 10), m.gold, { at: [0, 0, z * width * 0.42] });
    for (const [x, lean] of [[-0.62, -0.1], [-0.02, 0.03], [0.52, 0.12]]) {
      add(root, taperedTube([[x, 0.02, 0], [x + lean * 0.3, -0.16, 0], [x + lean, -0.35, 0]], [0.026, 0.016, 0.026], 12), m.gold, { at: [0, 0, z * width * 0.42] });
    }
  }

  // The shell between the panels, and the seat
  const shell = (points: [number, number][], material: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0))).getPoints(40);
    const positions = curve.flatMap((p) => [p.x, p.y, -width / 2, p.x, p.y, width / 2]);
    const index = curve.slice(1).flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    add(root, geometry, material);
  };
  shell([[-1.1, 1.1], [-1.14, 0.75], [-1.02, 0.3], [-0.78, 0.07], [-0.3, 0.0], [0.4, 0.0], [0.82, 0.14], [1.01, 0.5], [1.03, 0.85], [0.95, 0.98]], m.lacquer);
  shell([[-0.62, 0.86], [-0.5, 0.6], [-0.1, 0.46], [0.3, 0.44]], m.inside);

  // Sack of presents
  const sack = roughen(new THREE.SphereGeometry(0.46, 40, 30), 0.035, 5);
  add(root, sack, m.sack, { at: [-0.66, 0.95, 0], scale: [0.85, 1.0, 0.95] });
  add(root, roughen(new THREE.TorusGeometry(0.27, 0.06, 10, 36), 0.02, 9), m.sack, { at: [-0.68, 1.34, 0], turn: [Math.PI / 2, 0.15, 0] });
  const treats = treatMaterial();
  const presents: [number, number, Point, Point][] = [
    [1, 0.62, [-0.8, 1.5, 0.1], [0.15, 0.4, 0.2]],
    [0, 0.6, [-0.5, 1.48, -0.12], [-0.1, 0.9, -0.22]],
    [2, 0.52, [-0.48, 1.42, 0.2], [0.35, 0.2, -0.3]],
    [3, 0.55, [-0.88, 1.42, -0.19], [-0.2, 0.3, 0.35]],
    [9, 0.75, [-0.62, 1.66, 0.06], [0.2, 0.5, 0.25]],
    [10, 0.65, [-0.36, 1.5, 0.04], [-0.2, -0.4, -0.5]],
    [14, 0.75, [-0.7, 1.68, -0.16], [-0.3, 0.7, 0.2]],
  ];
  for (const [kind, size, at, turn] of presents) add(root, RECIPES[kind].build(), treats, { at, turn, scale: [size, size, size] });

  const santa = createSantaMan();
  santa.root.scale.setScalar(1.12);
  const seat = group(root, 0.12, 0.44, 0);
  seat.add(santa.root);
  const hand = new THREE.Group();

  // Lantern on the prow
  const lantern = group(root, 1.0, 1.1, 0);
  add(lantern, new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa63d, emissiveIntensity: 4 }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffa54a, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 }));
  halo.scale.setScalar(0.8);
  lantern.add(halo);
  const light = new THREE.PointLight(0xffb060, 0.7, 3.2, 1.6);
  light.position.set(-0.2, 0.25, 0);
  lantern.add(light);
  const tail = group(root, -1.2, -0.25, 0);

  return {
    root,
    hand,
    tail,
    live: (seconds, towards, laugh) => {
      santa.live(seconds, towards, laugh);
      // The reins are in the hand that isn't waving
      santa.hands[towards < 0 ? 1 : 0].add(hand);
      halo.material.opacity = 0.6 + Math.sin(seconds * 11) * 0.07;
    },
  };
}
