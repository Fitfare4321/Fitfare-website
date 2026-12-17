import * as THREE from "three";
import { furMaterial, furOf } from "./fur";
import { furTexture, loft, noise3, roughen, taperedTube, type Point } from "./kit";

/** Santa from the seat up: sculpted face, layered beard, velvet coat. Faces +x, sits at the origin. */

type Place = { at?: Point; turn?: Point; scale?: Point };

function place<T extends THREE.Object3D>(parent: THREE.Object3D, object: T, { at, turn, scale }: Place = {}) {
  if (at) object.position.set(...at);
  if (turn) object.rotation.set(...turn);
  if (scale) object.scale.set(...scale);
  parent.add(object);
  return object;
}

function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, where?: Place) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return place(parent, mesh, where);
}

const group = (parent: THREE.Object3D, ...at: Point) => place(parent, new THREE.Group(), { at });

const SKIN = new THREE.Color(0xdb9a76);
const ROSY = new THREE.Color(0xc64a3c);
const SHADE = new THREE.Color(0xa0644c);

/** A head pushed and pulled into a face, with warm cheeks and nose. */
function faceShape() {
  const geometry = new THREE.SphereGeometry(1, 110, 84);
  const bumps: { at: Point; wide: number; push: number; rosy?: number; shade?: number }[] = [
    { at: [1, -0.05, 0], wide: 0.13, push: 0.3, rosy: 0.75 },
    { at: [1, 0.07, 0], wide: 0.1, push: 0.13, rosy: 0.2 },
    { at: [1, 0.2, 0], wide: 0.1, push: 0.05 },
  ];
  for (const s of [-1, 1]) {
    bumps.push(
      { at: [1, -0.1, s * 0.115], wide: 0.075, push: 0.1, rosy: 0.5 },
      { at: [0.9, 0.14, s * 0.34], wide: 0.17, push: -0.1, shade: 0.4 },
      { at: [0.84, -0.15, s * 0.5], wide: 0.24, push: 0.13, rosy: 0.8 },
      { at: [0.88, 0.36, s * 0.3], wide: 0.2, push: 0.055 }
    );
  }
  const { position } = geometry.attributes;
  const colours = new Float32Array(position.count * 3);
  const here = new THREE.Vector3();
  const colour = new THREE.Color();
  const centres = bumps.map(({ at }) => new THREE.Vector3(...at).normalize());
  for (let i = 0; i < position.count; i++) {
    here.fromBufferAttribute(position, i).normalize();
    let radius = 1;
    colour.copy(SKIN);
    bumps.forEach(({ wide, push, rosy = 0, shade = 0 }, n) => {
      const near = Math.exp(-here.distanceToSquared(centres[n]) / (wide * wide));
      radius += push * near;
      colour.lerp(ROSY, rosy * near).lerp(SHADE, shade * near);
    });
    // Fine skin texture and blotches
    const grain = noise3(here.x * 9 + 20, here.y * 9 + 20, here.z * 9 + 20) - 0.5;
    colour.lerp(ROSY, Math.max(0, grain) * 0.22);
    radius += (noise3(here.x * 26 + 40, here.y * 30 + 40, here.z * 26 + 40) - 0.5) * 0.008;
    here.multiplyScalar(radius);
    position.setXYZ(i, here.x * 0.97, here.y * 1.08, here.z * 0.92);
    colour.toArray(colours, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A beard falling in wavy locks over the chest. */
function beardShape() {
  const geometry = loft(
    [
      { at: [0.06, 0.0, 0], up: 0.03, side: 0.13 },
      { at: [0.085, -0.055, 0], up: 0.095, side: 0.188 },
      { at: [0.115, -0.14, 0], up: 0.115, side: 0.205 },
      { at: [0.15, -0.25, 0], up: 0.11, side: 0.185 },
      { at: [0.185, -0.36, 0], up: 0.085, side: 0.135 },
      { at: [0.2, -0.45, 0], up: 0.045, side: 0.065 },
      { at: [0.2, -0.49, 0], up: 0.005, side: 0.006 },
    ],
    64,
    56
  );
  const { position, normal } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const wave = Math.sin(y * 34 + z * 9) * 0.012;
    const lock = Math.abs(Math.sin((z + wave) * 46 + noise3(x * 8, y * 5 + 9, z * 8) * 5));
    const push = (lock - 0.5) * 0.026 * Math.min(1, Math.max(0, -y * 9));
    position.setXYZ(i, x + normal.getX(i) * push, y + normal.getY(i) * push, z + normal.getZ(i) * push);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Cloth that gathers: long folds across a sleeve or coat. */
function foldCloth(geometry: THREE.BufferGeometry, amount: number, frequency: Point) {
  geometry.computeVertexNormals();
  const { position, normal } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const fold = noise3(x * frequency[0] + 11, y * frequency[1] + 7, z * frequency[2] + 3);
    const push = (1 - Math.abs(fold * 2 - 1) * 1.6) * amount;
    position.setXYZ(i, x + normal.getX(i) * push, y + normal.getY(i) * push, z + normal.getZ(i) * push);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export interface SantaMan {
  root: THREE.Group;
  /** Where he holds the reins when his left or right hand has them. */
  hands: [THREE.Object3D, THREE.Object3D];
  /** `towards` turns him to the viewer (-1 to 1), `laugh` opens his mouth and shakes his belly (0 to 1). */
  live: (seconds: number, towards: number, laugh: number) => void;
}

export function createSantaMan(): SantaMan {
  const nap = furTexture();
  const standard = (color: number, roughness: number, more: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...more });
  const m = {
    skin: new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.52, sheen: 0.35, sheenColor: new THREE.Color(0xff8a6a), sheenRoughness: 0.5 }),
    lid: standard(0xcb8a69, 0.55),
    white: new THREE.MeshPhysicalMaterial({ color: 0xf6f1ea, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
    iris: new THREE.MeshPhysicalMaterial({ color: 0x2f76b8, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03 }),
    pupil: standard(0x050505, 0.1),
    glint: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    mouth: standard(0x3a0a0c, 0.6),
    lip: standard(0xb5524a, 0.45),
    velvet: new THREE.MeshPhysicalMaterial({ color: 0x8c040b, roughness: 0.86, sheen: 0.45, sheenColor: new THREE.Color(0xc81a1a), sheenRoughness: 0.38, envMapIntensity: 0.6, bumpMap: nap, bumpScale: 0.35 }),
    wool: standard(0xa9a39c, 1),
    hairBase: standard(0x9d968e, 1),
    leather: new THREE.MeshPhysicalMaterial({ color: 0x15100e, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.35 }),
    gold: standard(0xf0b64a, 0.2, { metalness: 1 }),
    glove: standard(0xf2efea, 0.85, { bumpMap: nap, bumpScale: 0.6 }),
    beard: furMaterial({ color: 0xf3eee6, length: 0.062, density: 105, comb: [0.12, -0.8, 0], curl: 0.8, roots: 0.34 }),
    brow: furMaterial({ color: 0xf4efe8, length: 0.026, density: 135, comb: [0.2, -0.35, 0], curl: 0.7, roots: 0.42 }),
    trim: furMaterial({ color: 0xf2f0ee, length: 0.042, density: 92, comb: [0, -0.22, 0], curl: 0.6, roots: 0.36 }),
  };
  const furry = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, kind: "beard" | "brow" | "trim", layers: number, where?: Place) => {
    add(parent, geometry, kind === "trim" ? m.wool : m.hairBase, where);
    place(parent, furOf(geometry, m[kind], layers), where);
  };

  const root = new THREE.Group();
  const torso = group(root, 0, 0, 0);

  // Coat: a big belly over the belt
  const coat = loft(
    [
      { at: [0.02, -0.04, 0], up: 0.36, side: 0.35 },
      { at: [0.03, 0.06, 0], up: 0.4, side: 0.385 },
      { at: [0.055, 0.2, 0], up: 0.41, side: 0.4 },
      { at: [0.05, 0.34, 0], up: 0.4, side: 0.395 },
      { at: [0.02, 0.48, 0], up: 0.33, side: 0.365 },
      { at: [-0.01, 0.62, 0], up: 0.25, side: 0.315 },
      { at: [-0.01, 0.73, 0], up: 0.17, side: 0.2 },
      { at: [0, 0.8, 0], up: 0.1, side: 0.11 },
    ],
    72,
    64
  );
  const belly = group(torso, 0, 0, 0);
  add(belly, foldCloth(coat, 0.012, [5, 9, 5]), m.velvet);
  const belt = new THREE.CylinderGeometry(0.425, 0.418, 0.095, 72, 1, true);
  add(belly, belt, m.leather, { at: [0.05, 0.2, 0], scale: [1, 1, 0.975] });
  for (const y of [0.155, 0.245]) add(belly, new THREE.TorusGeometry(0.423, 0.006, 6, 72), m.leather, { at: [0.05, y, 0], turn: [Math.PI / 2, 0, 0], scale: [1, 0.975, 1] });
  // Square buckle with a pin
  for (const [y, z, h, w] of [[0.07, 0, 0.022, 0.17], [-0.07, 0, 0.022, 0.17], [0, 0.076, 0.15, 0.022], [0, -0.076, 0.15, 0.022], [0, 0.02, 0.016, 0.1]]) {
    add(belly, new THREE.BoxGeometry(0.02, h, w), m.gold, { at: [0.482, 0.2 + y, z] });
  }
  furry(belly, roughen(taperedTube([[0.4, -0.02, 0], [0.455, 0.12, 0], [0.462, 0.28, 0], [0.42, 0.42, 0], [0.32, 0.56, 0], [0.2, 0.7, 0]], [0.05, 0.048, 0.047, 0.046, 0.045], 40, 16), 0.008, 20), "trim", 12);
  // Deep fur collar
  furry(torso, roughen(new THREE.TorusGeometry(0.17, 0.078, 18, 56), 0.014, 12), "trim", 14, { at: [-0.005, 0.73, 0], turn: [Math.PI / 2, 0.14, 0], scale: [1.02, 1.28, 0.95] });

  const head = group(torso, 0.035, 0.94, 0);
  add(head, faceShape(), m.skin, { scale: [0.195, 0.195, 0.195] });

  // Eyes with lids that blink and crinkle when he laughs
  const eyeRadius = 0.0245;
  const ball = new THREE.SphereGeometry(eyeRadius, 28, 20);
  const cap = (angle: number, grow: number) => new THREE.SphereGeometry(eyeRadius * grow, 28, 12, 0, Math.PI * 2, 0, angle);
  const lidShape = new THREE.SphereGeometry(eyeRadius * 1.14, 28, 14, 0, Math.PI * 2, 0, 1.3);
  const lids: { upper: THREE.Group; lower: THREE.Group }[] = [];
  const eyes: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const socket = group(head, 0.1585, 0.031, s * 0.0605);
    const eye = group(socket, 0, 0, 0);
    add(eye, ball, m.white);
    const front: Point = [0, 0, -Math.PI / 2];
    add(eye, cap(0.56, 1.012), m.iris, { turn: front });
    add(eye, cap(0.27, 1.024), m.pupil, { turn: front });
    add(eye, new THREE.SphereGeometry(0.0034, 8, 8), m.glint, { at: [0.0235, 0.009, 0.006] });
    const upper = group(socket, 0, 0, 0);
    add(upper, lidShape, m.lid);
    const lower = group(socket, 0, 0, 0);
    add(lower, lidShape, m.lid, { turn: [Math.PI, 0, 0] });
    lids.push({ upper, lower });
    eyes.push(eye);
    furry(head, roughen(taperedTube([[0.2, 0.072, s * 0.022], [0.203, 0.086, s * 0.05], [0.185, 0.086, s * 0.083], [0.15, 0.066, s * 0.112]], [0.008, 0.015, 0.013, 0.004], 18, 12), 0.003, 50), "brow", 9);
    // Little gold reading glasses, low on the nose
    add(head, new THREE.TorusGeometry(0.037, 0.0028, 8, 44), m.gold, { at: [0.224, 0.004, s * 0.058], turn: [0, Math.PI / 2, s * 0.02], scale: [1, 0.82, 1] });
    add(head, taperedTube([[0.222, 0.008, s * 0.095], [0.17, 0.022, s * 0.145], [0.05, 0.03, s * 0.188]], [0.0024, 0.0022, 0.002], 14, 6), m.gold);
  }
  add(head, taperedTube([[0.224, 0.008, -0.022], [0.238, 0.016, 0], [0.224, 0.008, 0.022]], [0.0025, 0.0025, 0.0025], 10, 6), m.gold);

  const mouth = add(head, new THREE.SphereGeometry(0.04, 24, 16), m.mouth, { at: [0.185, -0.1, 0] });
  const lip = add(head, taperedTube([[0.196, -0.108, -0.042], [0.222, -0.124, 0], [0.196, -0.108, 0.042]], [0.005, 0.0115, 0.005], 16, 10), m.lip);

  // Hair round the back and sides, then beard and moustache
  furry(head, roughen(new THREE.SphereGeometry(0.205, 40, 30), 0.014, 12, [1, 0.5, 1]), "beard", 12, { at: [-0.052, -0.035, 0], scale: [0.96, 1.02, 0.98] });
  const beard = group(head, 0.015, -0.085, 0);
  furry(beard, beardShape(), "beard", 18);
  for (const s of [-1, 1]) {
    furry(head, roughen(taperedTube([[0.02, 0.08, s * 0.185], [0.055, -0.01, s * 0.188], [0.085, -0.1, s * 0.172]], [0.026, 0.038, 0.05], 16, 14), 0.008, 26), "beard", 12);
    furry(
      head,
      roughen(taperedTube([[0.222, -0.07, s * 0.004], [0.232, -0.086, s * 0.045], [0.205, -0.108, s * 0.1], [0.155, -0.112, s * 0.15], [0.12, -0.085, s * 0.18]], [0.022, 0.031, 0.029, 0.018, 0.004], 30, 16), 0.004, 46),
      "brow",
      14
    );
  }

  // Hat: fur band, velvet that flops back, pompom
  furry(head, roughen(new THREE.TorusGeometry(0.178, 0.046, 18, 64), 0.008, 22), "trim", 14, { at: [-0.022, 0.135, 0], turn: [Math.PI / 2, 0.2, 0], scale: [1, 1, 1.05] });
  const hat = group(head, -0.03, 0.14, 0);
  const crown = taperedTube([[0.005, -0.02, 0], [-0.01, 0.08, 0.005], [-0.03, 0.18, 0.04], [-0.07, 0.225, 0.13], [-0.095, 0.16, 0.235], [-0.085, 0.03, 0.285]], [0.186, 0.172, 0.137, 0.1, 0.066, 0.03], 56, 40);
  add(hat, foldCloth(crown, 0.02, [12, 15, 11]), m.velvet);
  const pompom = group(hat, -0.08, -0.02, 0.295);
  furry(pompom, roughen(new THREE.SphereGeometry(0.058, 30, 24), 0.006, 24), "trim", 16);

  const glove = (parent: THREE.Object3D, z: number) => {
    const hand = group(parent, 0.31, 0.03, 0);
    add(hand, new THREE.SphereGeometry(0.062, 24, 18), m.glove, { at: [0.015, 0, 0], scale: [1.12, 0.62, 1] });
    // Four fingers and a thumb, a little spread
    for (let i = 0; i < 4; i++) {
      const across = (i - 1.5) * 0.029;
      const long = [0.075, 0.088, 0.084, 0.066][i];
      add(hand, taperedTube([[0.05, 0, across * 0.9], [0.05 + long * 0.55, 0.006, across * 1.2], [0.055 + long, -0.004, across * 1.35]], [0.0195, 0.0185, 0.0145], 12, 12), m.glove);
      add(hand, new THREE.SphereGeometry(0.0146, 12, 10), m.glove, { at: [0.055 + long, -0.004, across * 1.35] });
    }
    add(hand, taperedTube([[-0.005, 0.002, -z * 0.035], [0.035, 0.01, -z * 0.082], [0.07, 0.012, -z * 0.094]], [0.021, 0.02, 0.0155], 12, 12), m.glove);
    add(hand, new THREE.SphereGeometry(0.0156, 12, 10), m.glove, { at: [0.07, 0.012, -z * 0.094] });
    return hand;
  };
  const arm = (z: number) => {
    const shoulder = group(torso, 0.0, 0.6, z * 0.265);
    add(shoulder, foldCloth(taperedTube([[-0.02, 0.02, -z * 0.03], [0.1, -0.06, z * 0.045], [0.27, -0.1, z * 0.02]], [0.125, 0.118, 0.095], 30, 28), 0.01, [16, 12, 12]), m.velvet);
    const elbow = group(shoulder, 0.26, -0.1, z * 0.02);
    add(elbow, new THREE.SphereGeometry(0.093, 24, 18), m.velvet);
    add(elbow, foldCloth(taperedTube([[-0.02, 0, 0], [0.1, 0.02, 0], [0.23, 0.03, 0]], [0.096, 0.09, 0.084], 24, 28), 0.009, [20, 12, 12]), m.velvet);
    furry(elbow, roughen(new THREE.TorusGeometry(0.066, 0.036, 14, 40), 0.006, 26), "trim", 12, { at: [0.235, 0.03, 0], turn: [0, Math.PI / 2, 0] });
    return { shoulder, elbow, hand: glove(elbow, z) };
  };
  const arms = [arm(-1), arm(1)];

  return {
    root,
    hands: [arms[0].hand, arms[1].hand],
    live: (seconds, towards, laugh) => {
      root.rotation.y = -towards * 0.85;
      const viewerSide = towards < 0 ? 0 : 1;
      arms.forEach(({ shoulder, elbow, hand }, side) => {
        const z = side ? 1 : -1;
        if (side === viewerSide) {
          // Waves a big, friendly wave, palm to the viewer
          const sway = Math.sin(seconds * 6.4);
          shoulder.rotation.set(z * 0.72, 0, 1.02 + Math.sin(seconds * 1.1) * 0.06);
          elbow.rotation.set(0, z * 0.1, 0.6 + sway * 0.3);
          hand.rotation.set(-z * 1.25, 0, Math.sin(seconds * 6.4 - 0.7) * 0.28);
        } else {
          shoulder.rotation.set(0, z * 0.22, -0.16 + Math.sin(seconds * 3) * 0.05);
          elbow.rotation.set(0, 0, 0.24 + Math.sin(seconds * 3 + 0.6) * 0.05);
          hand.rotation.set(0, 0, -0.3);
        }
      });
      const shake = Math.sin(seconds * 25) * laugh;
      belly.scale.set(1 + shake * 0.022, 1 - shake * 0.016, 1 + shake * 0.016);
      torso.rotation.z = laugh * 0.07 + Math.sin(seconds * 1.7) * 0.015;
      head.rotation.set(0, -towards * 0.4, Math.sin(seconds * 2.1) * 0.035 + laugh * 0.13 + 0.02);
      mouth.scale.set(0.75, 0.32 + laugh * 0.75, 0.95 + laugh * 0.12);
      mouth.position.y = -0.1 - laugh * 0.018;
      lip.position.y = -laugh * 0.034;
      beard.rotation.z = -laugh * 0.09 + Math.sin(seconds * 2.6) * 0.02;
      hat.scale.z = viewerSide ? 1 : -1; // the pompom hangs on the side the viewer sees
      hat.rotation.z = Math.sin(seconds * 2.7) * 0.06 - laugh * 0.05;
      pompom.position.y = -0.02 + Math.sin(seconds * 5.4) * 0.012;
      // Blinks every few seconds; eyes narrow with a smile
      const blink = Math.max(0, 1 - Math.abs((seconds % 3.7) - 0.12) / 0.09);
      lids.forEach(({ upper, lower }) => {
        upper.rotation.z = 0.16 - laugh * 0.16 - blink * 0.75;
        lower.rotation.z = -0.34 + laugh * 0.26 + blink * 0.2;
      });
      eyes.forEach((eye) => (eye.rotation.y = -towards * 0.12));
      root.position.y = Math.abs(Math.sin(seconds * 8)) * 0.01;
    },
  };
}
