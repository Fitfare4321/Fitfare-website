import * as THREE from "three";
import { addReflections, createRenderer, disposeScene, releaseRenderer, roughen, taperedTube, type Point } from "./kit";
import { deliveries, type Delivery } from "./deliveries";
import { SnowField } from "./snow-field";
import { snowMaterial, tickSnow } from "./snow-material";
import { RECIPES, TreatPictures, type Treat } from "./treats";

export type Step = "roll" | "grow" | "second" | "stack" | "done";

const FAR = -9;
const NEAR = 4.4;
/** Roughly the highest point of the drifts at the back. */
const RIDGE = { y: 0.62, z: -6 };
const START_RADIUS = 0.09;
const CRUMBS = 420;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

interface Ball {
  holder: THREE.Group;
  /** Turns as it rolls; the holder stays upright. */
  mesh: THREE.Mesh;
  radius: number;
  /** Centre height above the snow right now. */
  lift: number;
  squash: number;
  squashSpeed: number;
}

interface Snowman {
  root: THREE.Group;
  base: Ball;
  head: Ball;
  parts: { object: THREE.Object3D; delay: number; size: number }[];
  arms: THREE.Group[];
  age: number;
  /** Counts down while it hops about. */
  joy: number;
  leaving: number;
}

/** Something from Santa's sleigh, falling onto the snow or lying in it. */
interface Landing extends Treat {
  speed: THREE.Vector3;
  axis: THREE.Vector3;
  spin: number;
  /** The size it should have here; it arrives at the size it had on the rest of the page. */
  full: number;
  bounces: number;
  /** How it lies once it's still. */
  lying: THREE.Quaternion | null;
  sunk: number;
  leaving: number;
}

/** Where the pretend hand is that shows how it's done, in pixels. */
export interface Hand {
  x: number;
  y: number;
  isDown: boolean;
}

/** One move of the demonstration: from and to are shares of the width and of the rolling area's depth. */
interface Move {
  seconds: number;
  isDown: boolean;
  at: (t: number) => [number, number];
}

const glide = (t: number) => t * t * (3 - 2 * t);

/** Springy "pop" from 0 to 1. */
const pop = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2));

/** The snowy ground at the bottom of the footer, where visitors roll snowballs and build snowmen. */
export class SnowmanScene {
  onStep: (step: Step) => void = () => undefined;
  /** Moves the pretend hand; null hides it. */
  onHand: (hand: Hand | null) => void = () => undefined;
  private demo: { moves: Move[]; move: number; seconds: number } | null = null;
  private landings: Landing[] = [];
  private pictures: TreatPictures | null = null;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  private freeReflections: () => void;
  private ballSnow = snowMaterial(0.035);
  private base: Ball | null = null;
  private head: Ball | null = null;
  private held: Ball | null = null;
  private snowmen: Snowman[] = [];
  private goal = new THREE.Vector3();
  private isOnTop = false;
  private ray = new THREE.Raycaster();
  private view = { width: 1, height: 1, horizon: 0, frontZ: 1, half: 3 };
  private crumbs: THREE.Points;
  private crumbData = { speed: new Float32Array(CRUMBS * 3), age: new Float32Array(CRUMBS).fill(9), floor: new Float32Array(CRUMBS), next: 0 };
  private seconds = 0;
  private step: Step = "roll";
  private materials;
  /** Shared by every coal, so a snowman appears without a stutter. */
  private pebbleShape = roughen(new THREE.IcosahedronGeometry(1, 4), 0.14, 5);

  /** Builds the scene over a few frames, so the page never stutters. */
  static async create(canvas: HTMLCanvasElement) {
    const field = new SnowField(26, FAR, NEAR);
    await nextFrame();
    const ballShape = roughen(new THREE.IcosahedronGeometry(1, 28), 0.045, 2.6);
    await nextFrame();
    return new SnowmanScene(canvas, field, ballShape);
  }

  private constructor(canvas: HTMLCanvasElement, private field: SnowField, private ballShape: THREE.BufferGeometry) {
    this.renderer = createRenderer(canvas);
    this.renderer.toneMappingExposure = 1.04;
    this.freeReflections = addReflections(this.renderer, this.scene, 0.12);

    // Moonlight from behind one shoulder, warm light from the string lights, blue night sky
    this.scene.add(new THREE.HemisphereLight(0x7fa8f5, 0x2a3b60, 0.42));
    const moon = new THREE.DirectionalLight(0xeaf1ff, 3.7);
    moon.position.set(-7.5, 4.6, 1.2);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.normalBias = 0.02;
    moon.shadow.radius = 5;
    Object.assign(moon.shadow.camera, { left: -7, right: 7, top: 5, bottom: -5, near: 1, far: 22 });
    this.scene.add(moon);
    // Picks out dark shapes, like the hat, against the night
    const rim = new THREE.DirectionalLight(0x9cc0ff, 1.5);
    rim.position.set(5, 5, -7);
    this.scene.add(rim);
    for (const [colour, x, z, power] of [[0xffa04a, 2.8, 0.4, 7], [0xff5f4e, -5.2, -2.2, 4], [0x4f97ff, 6, -2.4, 6]] as const) {
      const light = new THREE.PointLight(colour, power, 9, 1.8);
      light.position.set(x, 2.3, z);
      this.scene.add(light);
    }
    this.scene.add(this.field.mesh);

    this.materials = {
      coal: new THREE.MeshStandardMaterial({ color: 0x14120f, roughness: 0.55 }),
      carrot: new THREE.MeshStandardMaterial({ color: 0xe8731c, roughness: 0.62 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x8a6444, roughness: 0.95 }),
      felt: new THREE.MeshStandardMaterial({ color: 0x23252f, roughness: 0.8 }),
      band: new THREE.MeshStandardMaterial({ color: 0xb3151f, roughness: 0.7 }),
      knit: new THREE.MeshStandardMaterial({ color: 0xc0202a, roughness: 0.95 }),
      knitPale: new THREE.MeshStandardMaterial({ color: 0xf3ead9, roughness: 0.95 }),
    };

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(CRUMBS * 3).fill(-50), 3));
    geometry.setAttribute("size", new THREE.BufferAttribute(new Float32Array(CRUMBS), 1));
    this.crumbs = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: { scale: { value: 1 } },
        vertexShader: `attribute float size; uniform float scale;
          void main(){ vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=size*scale/-p.z; }`,
        fragmentShader: `void main(){ vec2 c=gl_PointCoord*2.-1.; float d=dot(c,c); if(d>1.) discard;
          float lit=.62+.38*clamp(-c.x*.45-c.y*.7+.45,0.,1.); gl_FragColor=vec4(vec3(.82,.89,1.)*lit,smoothstep(1.,.55,d)); }`,
        transparent: true,
        depthWrite: false,
      })
    );
    this.crumbs.frustumCulled = false;
    this.scene.add(this.crumbs);
  }

  /** Loads the shaders, including those for a ball and a snowman's parts, before anyone needs them. */
  async prepare() {
    const all: THREE.Material[] = [this.ballSnow, ...Object.values<THREE.Material>(this.materials)];
    const samples = all.map((material) => {
      const mesh = new THREE.Mesh(material === this.ballSnow ? this.ballShape : this.pebbleShape, material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.scale.setScalar(0.001);
      mesh.position.set(0, -1, 0);
      this.scene.add(mesh);
      return mesh;
    });
    await this.renderer.compileAsync(this.scene, this.camera);
    await nextFrame();
    this.renderer.render(this.scene, this.camera);
    samples.forEach((mesh) => this.scene.remove(mesh));
    const pictures = await TreatPictures.create(12);
    pictures.show([{ kind: 0, position: new THREE.Vector3(0, -1, 0), turn: new THREE.Quaternion(), scale: 0.001 }]);
    this.scene.add(pictures.group);
    await this.renderer.compileAsync(this.scene, this.camera);
    await nextFrame();
    this.renderer.render(this.scene, this.camera);
    this.pictures = pictures;
  }

  /** A pretend hand builds a snowman, so visitors see at once what the snow is for. */
  startDemo() {
    if (this.demo || this.base || this.head || this.snowmen.length) return;
    // Off to one side, so it doesn't hide the guide
    const body: [number, number] = [this.view.width < 700 ? 0.2 : 0.25, 0.5];
    const top: [number, number] = [body[0], -0.4];
    const line = (from: [number, number], to: [number, number], bend = 0) => (t: number): [number, number] => {
      const e = glide(t);
      return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e + Math.sin(e * Math.PI) * bend];
    };
    const swing = (from: [number, number], to: [number, number], turns: number, wide: number) => (t: number): [number, number] => {
      const e = glide(t);
      const loop = Math.sin(e * Math.PI * turns) * wide * (1 - e * 0.3);
      return [from[0] + (to[0] - from[0]) * e + loop, from[1] + (to[1] - from[1]) * e + Math.sin(e * Math.PI * 2) * 0.22];
    };
    const [first, second]: [number, number][] = [[0.62, 0.85], [0.6, 0.9]];
    this.demo = {
      move: 0,
      seconds: 0,
      moves: [
        { seconds: 0.9, isDown: false, at: line([0.72, 1.2], first) },
        { seconds: 4.2, isDown: true, at: swing(first, body, 3, 0.16) },
        { seconds: 1.1, isDown: false, at: line(body, second, 0.25) },
        { seconds: 2.7, isDown: true, at: swing(second, [0.48, 0.6], 2, 0.12) },
        { seconds: 0.8, isDown: true, at: line([0.48, 0.6], top) },
        { seconds: 0.35, isDown: true, at: () => top },
        { seconds: 0.6, isDown: false, at: line(top, [top[0] + 0.12, -0.2]) },
      ],
    };
  }

  /** The visitor takes over, also halfway through. */
  stopDemo() {
    if (!this.demo) return;
    this.demo = null;
    this.held = null;
    this.isOnTop = false;
    this.onHand(null);
  }

  private playDemo(dt: number) {
    const { demo } = this;
    if (!demo) return;
    const move = demo.moves[demo.move];
    const isFirst = demo.seconds === 0;
    demo.seconds += dt;
    const [across, deep] = move.at(Math.min(1, demo.seconds / move.seconds));
    const front = this.view.frontZ;
    const back = Math.min(-3, front - 1.2);
    const spot = new THREE.Vector3((across - 0.5) * 2 * this.view.half, 0, front + (back - front) * (1 - deep) * 0.8);
    const pixel = (point: THREE.Vector3): [number, number] => {
      const { x, y } = point.project(this.camera);
      return [((x + 1) / 2) * this.view.width, ((1 - y) / 2) * this.view.height];
    };
    if (deep < 0.2 && this.base) {
      // Up onto the first ball
      spot.x = this.base.holder.position.x + spot.x - (demo.moves[4].at(1)[0] - 0.5) * 2 * this.view.half;
      spot.y = this.base.lift + this.base.radius * 1.5;
      spot.z = this.base.holder.position.z;
    }
    const [x, y] = pixel(spot.clone());
    if (move.isDown) {
      if (isFirst && !this.held) this.grab(x, y);
      this.drag(x, y);
    }
    // The hand rests on the ball it's rolling
    const hand = move.isDown && this.held ? this.held.holder.position.clone() : spot;
    if (move.isDown && this.held) hand.y += this.held.lift;
    const [handX, handY] = pixel(hand);
    this.onHand({ x: handX, y: handY, isDown: move.isDown });
    if (demo.seconds < move.seconds) return;
    demo.seconds = 0;
    demo.move++;
    const next = demo.moves[demo.move];
    if (move.isDown && !next?.isDown) this.drop();
    if (next) return;
    this.demo = null;
    this.onHand(null);
  }

  /**
   * Both as shares of the height, 0 at the top: `horizon` is where the snow begins, and `floor` is how far
   * down balls may be rolled before they'd hide the footer links.
   */
  resize(width: number, height: number, horizon: number, floor: number) {
    if (!width || !height) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 700 ? 2 : 1.5));
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;
    // Tall phones look from further back, so there is still room to roll
    const back = aspect < 1 ? 12.5 : 10;
    const up = back * 0.36;
    this.camera.position.set(0, up, back);
    // Tilted so the far ridge meets the horizon exactly where the page wants it
    const ridge = Math.atan((RIDGE.y - up) / (back - RIDGE.z));
    const pitch = ridge - Math.atan((1 - 2 * horizon) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.camera.rotation.set(pitch, 0, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    (this.crumbs.material as THREE.ShaderMaterial).uniforms.scale.value = this.renderer.domElement.height * 1.8;
    this.view = { width, height, horizon: 0, frontZ: 1, half: 3 };
    const front = this.groundAt(width / 2, height * floor);
    this.view.frontZ = THREE.MathUtils.clamp(front?.z ?? 1, -4.6, 2.6);
    const edge = this.groundAt(width, height * Math.min(0.95, floor));
    this.view.half = Math.max(0.8, edge?.x ?? 3);
    this.view.horizon = horizon * height;
    this.scene.fog = new THREE.Fog(0x04060c, back + 2, back + 11);
  }

  private get biggest() {
    return THREE.MathUtils.clamp(this.view.half * 0.22, 0.34, 0.66);
  }

  private aim(x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2((x / this.view.width) * 2 - 1, 1 - (y / this.view.height) * 2), this.camera);
    return this.ray.ray;
  }

  /** The point on level snow under this pixel; null above the horizon. */
  private groundAt(x: number, y: number) {
    if (y < this.view.horizon - 16) return null;
    const { origin, direction } = this.aim(x, y);
    const distance = direction.y < -0.001 ? -origin.y / direction.y : 1e4;
    const z = Math.max(FAR + 1, origin.z + direction.z * distance);
    return new THREE.Vector3(this.across(z), 0, z);
  }

  /** How far to the side the last aimed pixel is, at this distance. */
  private across(z: number) {
    const { origin, direction } = this.ray.ray;
    return origin.x + (direction.x / -direction.z) * (origin.z - z);
  }

  private ballUnder(x: number, y: number) {
    const ray = this.aim(x, y);
    const hit = (ball: Ball | null, generous: number) =>
      ball !== null && ray.distanceToPoint(ball.holder.position.clone().setY(ball.holder.position.y + ball.lift)) < ball.radius * generous;
    if (hit(this.head, 1.25)) return this.head;
    if (hit(this.base, 1.1)) return this.base;
    return null;
  }

  private setStep(step: Step) {
    if (this.step === step) return;
    this.step = step;
    this.onStep(step);
  }

  private makeBall(at: THREE.Vector3): Ball {
    const holder = new THREE.Group();
    const mesh = new THREE.Mesh(this.ballShape, this.ballSnow);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.quaternion.random();
    holder.add(mesh);
    holder.position.copy(at);
    this.scene.add(holder);
    return { holder, mesh, radius: START_RADIUS, lift: START_RADIUS, squash: 0, squashSpeed: 0 };
  }

  /** Is there something here to play with? Lets the page keep scrolling everywhere else. */
  canGrab(x: number, y: number) {
    return this.ballUnder(x, y) !== null || this.snowmanUnder(x, y) !== null || this.groundAt(x, y) !== null;
  }

  private snowmanUnder(x: number, y: number) {
    const ray = this.aim(x, y);
    return (
      this.snowmen.find(({ root, base, head, leaving }) =>
        leaving === 0 && [[base.lift, base.radius], [head.lift, head.radius]].some(([lift, r]) => ray.distanceToPoint(root.position.clone().setY(root.position.y + lift)) < r * 1.1)
      ) ?? null
    );
  }

  grab(x: number, y: number) {
    const friend = this.snowmanUnder(x, y);
    if (friend) {
      friend.joy = 1.6;
      this.burst(friend.root.position.clone().setY(friend.root.position.y + friend.head.lift), 26, 0.9);
      return true;
    }
    const ball = this.ballUnder(x, y);
    const point = this.groundAt(x, y);
    if (ball) {
      // With two balls the bigger one stays put as the body
      this.held = ball === this.base && this.head ? null : ball;
      if (this.held) this.goal.copy(this.held.holder.position);
      if (this.held === this.base) this.setStep("grow");
      return this.held !== null;
    }
    if (!point) return false;
    this.limit(point);
    if (this.base && this.base.radius < this.biggest * 0.5) {
      // The first ball never got big enough: start again
      this.crumble(this.base);
      this.base = null;
    }
    if (!this.base) this.base = this.held = this.makeBall(point);
    else {
      if (this.head) this.crumble(this.head);
      this.head = this.held = this.makeBall(point);
    }
    this.goal.copy(point);
    this.setStep(this.held === this.base ? "grow" : "second");
    return true;
  }

  private limit(point: THREE.Vector3) {
    const r = this.held?.radius ?? START_RADIUS;
    point.z = THREE.MathUtils.clamp(point.z, Math.min(-3, this.view.frontZ - 1.2), this.view.frontZ);
    point.x = this.across(point.z); // stays right under the cursor
    const side = this.view.half * (1 - (point.z - this.view.frontZ) * 0.06) - r;
    point.x = THREE.MathUtils.clamp(point.x, -side, side);
    return point;
  }

  drag(x: number, y: number) {
    if (!this.held) return;
    this.isOnTop = false;
    if (this.held === this.head && this.base) {
      // Held anywhere over the upper half of the body, or above it, it hops on, ready to be let go
      const { base, head } = this;
      const centre = base.holder.position.clone();
      centre.y += base.lift;
      const side = centre.clone().project(this.camera);
      const edge = centre.clone().setX(centre.x + base.radius).project(this.camera);
      const toX = (value: number) => ((value + 1) / 2) * this.view.width;
      const radius = toX(edge.x) - toX(side.x);
      const centreY = ((1 - side.y) / 2) * this.view.height;
      const isBigEnough = head.radius > base.radius * 0.42;
      if (isBigEnough && Math.abs(x - toX(side.x)) < radius * 1.35 && y < centreY + radius * 0.25 && y > centreY - radius * 4.5) {
        this.isOnTop = true;
        return;
      }
    }
    const point = this.groundAt(x, y);
    if (point) this.goal.copy(this.limit(point));
    else {
      // Above the horizon: follow sideways only
      this.aim(x, y);
      this.limit(this.goal);
    }
    this.keepApart();
  }

  /** The head rolls round the body, never through it. */
  private keepApart() {
    const { base, head } = this;
    if (!base || !head || this.held !== head) return;
    const away = this.goal.clone().sub(base.holder.position).setY(0);
    const gap = (base.radius + head.radius) * 0.92;
    if (away.length() >= gap) return;
    // To whichever side it came from
    away.set(Math.sign(head.holder.position.x - base.holder.position.x) || 1, 0, 0);
    this.goal.copy(base.holder.position).addScaledVector(away, gap).setY(0);
  }

  drop() {
    const { held } = this;
    this.held = null;
    if (!held) return;
    if (held === this.head && this.isOnTop && this.base) {
      this.finish(this.base, held);
      return;
    }
    held.squashSpeed = -1.6;
    this.burst(held.holder.position, Math.round(8 + held.radius * 24), 0.5);
    if (held === this.base) this.setStep(held.radius < this.biggest * 0.5 ? "grow" : "second");
    else this.setStep(this.base && held.radius > this.base.radius * 0.42 ? "stack" : "second");
  }

  private crumble(ball: Ball) {
    this.burst(ball.holder.position.clone().setY(ball.holder.position.y + ball.radius), Math.round(20 + ball.radius * 60), 0.7);
    this.scene.remove(ball.holder);
  }

  /** Loose snow thrown up from a point. */
  private burst(at: THREE.Vector3, count: number, force: number) {
    const { speed, age, floor } = this.crumbData;
    const { position, size } = this.crumbs.geometry.attributes;
    for (let n = 0; n < count; n++) {
      const i = this.crumbData.next;
      this.crumbData.next = (i + 1) % CRUMBS;
      const a = Math.random() * Math.PI * 2;
      const out = Math.random() * force;
      position.setXYZ(i, at.x + Math.cos(a) * 0.05, at.y + 0.03, at.z + Math.sin(a) * 0.05);
      speed.set([Math.cos(a) * out, (0.5 + Math.random()) * force * 1.5, Math.sin(a) * out], i * 3);
      age[i] = 0;
      floor[i] = this.field.heightAt(at.x, at.z);
      size.setX(i, 0.008 + Math.random() ** 3 * 0.034);
    }
    size.needsUpdate = true;
  }

  /** The second ball is on: sticks, coal, carrot, scarf and hat pop into place. */
  private finish(base: Ball, head: Ball) {
    const root = new THREE.Group();
    root.position.copy(base.holder.position);
    this.scene.add(root);
    for (const ball of [base, head]) {
      this.scene.remove(ball.holder);
      root.add(ball.holder);
      ball.holder.position.set(0, 0, 0);
    }
    head.lift = base.lift + base.radius * 0.8 + head.radius * 0.72;
    const b = base.radius;
    const r = head.radius;
    const parts: Snowman["parts"] = [];
    const { coal, carrot, wood, felt, band, knit, knitPale } = this.materials;
    const face = new THREE.Group();
    face.position.y = head.lift;
    const body = new THREE.Group();
    body.position.y = base.lift;
    root.add(face, body);
    // Faces the viewer, wherever it stands
    root.rotation.y = Math.atan2(this.camera.position.x - root.position.x, this.camera.position.z - root.position.z) * 0.8;

    const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, at: Point, delay: number, turn: Point = [0, 0, 0]) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...at);
      mesh.rotation.set(...turn);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.scale.setScalar(0);
      parent.add(mesh);
      parts.push({ object: mesh, delay, size: 1 });
      return mesh;
    };
    /** A point on a ball: degrees round to the side and up from the front. */
    const on = (radius: number, side: number, up: number, out = 0.97): Point => {
      const [s, u] = [THREE.MathUtils.degToRad(side), THREE.MathUtils.degToRad(up)];
      return [Math.sin(s) * Math.cos(u) * radius * out, Math.sin(u) * radius * out, Math.cos(s) * Math.cos(u) * radius * out];
    };
    const coals = (size: number, parent: THREE.Object3D, at: Point, delay: number) => {
      const mesh = add(parent, this.pebbleShape, coal, at, delay, [at[0] * 40, at[1] * 40, 0]);
      parts[parts.length - 1].size = size;
      return mesh;
    };

    for (const side of [-1, 1]) coals(r * 0.1, face, on(r, side * 21, 17, 1), 0.25 + (side + 1) * 0.06);
    for (let i = -2; i <= 2; i++) coals(r * 0.052, face, on(r, i * 12.5, -27 + i * i * 3.2, 1), 0.75 + (i + 2) * 0.05);
    add(face, roughen(taperedTube([[0, 0, 0], [0, 0.01 * r, r * 0.38], [r * 0.03, -0.02 * r, r * 0.78]], [r * 0.12, r * 0.085, r * 0.012], 24, 14), r * 0.012, 14 / r), carrot, on(r, 0, 0, 0.92), 0.5);
    for (let i = 0; i < 3; i++) coals(b * 0.066, body, on(b, 0, 36 - i * 23, 1), 0.95 + i * 0.08);

    // Striped scarf in the neck, with one end hanging
    const neck = (r * 0.8 + b * 0.62) * 0.62;
    const neckY = base.lift + b * 0.83;
    const scarf = new THREE.Group();
    scarf.position.y = neckY;
    root.add(scarf);
    scarf.scale.setScalar(0);
    const loops = 20;
    const loop = roughen(new THREE.TorusGeometry(neck, r * 0.135, 12, 8, (Math.PI * 2) / loops + 0.03), r * 0.012, 16 / r);
    for (let i = 0; i < loops; i++) {
      const arc = new THREE.Mesh(loop, i % 2 ? knitPale : knit);
      arc.rotation.set(Math.PI / 2 + 0.06, 0, (i / loops) * Math.PI * 2);
      arc.castShadow = arc.receiveShadow = true;
      scarf.add(arc);
    }
    const knot = roughen(new THREE.BoxGeometry(r * 0.3, r * 0.15, r * 0.09, 6, 4, 3), r * 0.01, 14 / r);
    for (let i = 0; i < 7; i++) {
      const piece = new THREE.Mesh(knot, i % 2 ? knitPale : knit);
      const t = i / 6;
      const angle = 0.5;
      const out = neck + r * 0.1 + Math.sin(Math.min(1, t * 1.1) * 1.6) * b * 0.16;
      piece.position.set(Math.sin(angle) * out, -r * 0.05 - i * r * 0.142, Math.cos(angle) * out);
      piece.rotation.set(-0.35 + t * 0.35, angle, 0.06);
      piece.castShadow = piece.receiveShadow = true;
      scarf.add(piece);
    }
    parts.push({ object: scarf, delay: 1.15, size: 1 });

    // Top hat, a little crooked, with snow on the brim
    const hat = new THREE.Group();
    hat.position.set(r * 0.05, r * 0.8, -r * 0.04);
    hat.rotation.set(-0.08, 0, -0.13);
    const profile = [[0, 0], [1.02, 0], [1.05, 0.03], [1.02, 0.07], [0.7, 0.08], [0.655, 0.14], [0.63, 0.9], [0.66, 1.0], [0.62, 1.04], [0, 1.05]].map(([x, y]) => new THREE.Vector2(x * r, y * r));
    const crown = new THREE.Mesh(new THREE.LatheGeometry(profile, 44), felt);
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.665, r * 0.685, r * 0.17, 44, 1, true), band);
    ribbon.position.y = r * 0.2;
    const dusting = new THREE.Mesh(roughen(new THREE.SphereGeometry(r * 0.6, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), r * 0.05, 4 / r), this.ballSnow);
    dusting.scale.y = 0.14;
    dusting.position.y = r * 1.02;
    hat.add(crown, ribbon, dusting);
    hat.traverse((object) => (object.castShadow = object.receiveShadow = true));
    hat.scale.setScalar(0);
    face.add(hat);
    parts.push({ object: hat, delay: 1.45, size: 1 });

    const arms = [-1, 1].map((side) => {
      const arm = new THREE.Group();
      arm.position.set(side * b * 0.86, b * 0.36, 0);
      arm.rotation.z = side * 0.5;
      const stick = (points: Point[], radii: number[]) => {
        const twig = new THREE.Mesh(roughen(taperedTube(points.map(([x, y, z]) => [x * side * b, y * b, z * b] as Point), radii.map((v) => v * b), 14, 8), b * 0.006, 12 / b), wood);
        twig.castShadow = twig.receiveShadow = true;
        arm.add(twig);
      };
      stick([[-0.1, 0, 0], [0.35, 0.06, 0.05], [0.7, 0.02, 0.03], [1.02, 0.14, 0.08]], [0.045, 0.036, 0.03, 0.012]);
      stick([[0.72, 0.03, 0.03], [0.86, 0.18, 0.06], [0.92, 0.33, 0.04]], [0.026, 0.018, 0.008]);
      stick([[0.8, 0.05, 0.05], [0.95, -0.02, 0.12], [1.08, -0.06, 0.12]], [0.022, 0.015, 0.007]);
      arm.scale.setScalar(0);
      body.add(arm);
      parts.push({ object: arm, delay: 1.7 + (side + 1) * 0.06, size: 1 });
      return arm;
    });

    base.squashSpeed = -1.5;
    head.squashSpeed = -2.4;
    this.burst(root.position.clone().setY(root.position.y + head.lift - r * 0.6), 46, 1);
    this.snowmen.push({ root, base, head, parts, arms, age: 0, joy: 0, leaving: 0 });
    // Keep the garden tidy: the oldest makes room
    const most = this.view.width < 700 ? 2 : 4;
    const standing = this.snowmen.filter(({ leaving }) => leaving === 0);
    if (standing.length > most) standing[0].leaving = 0.001;
    this.base = this.head = null;
    this.setStep("done");
  }

  private settleBall(ball: Ball, dt: number) {
    ball.squashSpeed += (-ball.squash * 190 - ball.squashSpeed * 15) * dt;
    ball.squash += ball.squashSpeed * dt;
    const s = ball.squash;
    ball.mesh.position.y = ball.lift + s * ball.radius * 0.5;
    // Squash the upright holder, so it stays level however the ball has turned
    ball.holder.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5);
    ball.mesh.scale.setScalar(ball.radius);
  }

  private moveBall(ball: Ball, dt: number) {
    const { position } = ball.holder;
    if (this.held === ball && !(this.isOnTop && ball === this.head)) {
      const follow = 1 - Math.exp(-11 * dt);
      const dx = (this.goal.x - position.x) * follow;
      const dz = (this.goal.z - position.z) * follow;
      const distance = Math.hypot(dx, dz);
      if (distance > 0.0004) {
        position.x += dx;
        position.z += dz;
        // Rolls without slipping
        const axis = new THREE.Vector3(dz, 0, -dx).normalize();
        ball.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, distance / ball.radius));
        // The further it rolls, the more snow sticks to it
        const most = ball === this.head && this.base ? this.base.radius * 0.74 : this.biggest;
        const before = ball.radius;
        ball.radius = Math.min(most, ball.radius + distance * 0.06 * Math.max(0, 1.04 - (ball.radius / most) ** 3));
        if (ball === this.head && this.base && ball.radius > this.base.radius * 0.5) this.setStep("stack");
        if (ball.radius > before + 1e-5) {
          this.field.press(position.x, position.z, ball.radius * 0.82, 0.06 + ball.radius * 0.26);
          if (Math.random() < distance * 14) this.burst(position, 1 + Math.round(ball.radius * 4), 0.35);
        } else this.field.press(position.x, position.z, ball.radius * 0.6, 0.03 + ball.radius * 0.12);
      }
    }
    const ground = this.field.heightAt(position.x, position.z);
    let height = ground;
    let lift = ball.radius * 0.88;
    if (this.held === ball && this.isOnTop && this.base) {
      // Hops up onto the body
      const { base } = this;
      const follow = 1 - Math.exp(-13 * dt);
      position.x += (base.holder.position.x - position.x) * follow;
      position.z += (base.holder.position.z - position.z) * follow;
      height = base.holder.position.y;
      lift = base.lift + base.radius * 0.8 + ball.radius * 0.86 + Math.sin(this.seconds * 6) * 0.012;
    }
    const ease = 1 - Math.exp(-15 * dt);
    position.y += (height - position.y) * ease;
    ball.lift += (lift - ball.lift) * ease;
    this.settleBall(ball, dt);
  }

  private moveSnowman(man: Snowman, dt: number) {
    man.age += dt;
    man.joy = Math.max(0, man.joy - dt);
    // Happy dance once everything is on, and whenever it's touched
    const isNew = man.age > 1.9 && man.age < 4.4;
    const joy = Math.max(Math.min(1, man.joy * 1.5), isNew ? Math.sin(((man.age - 1.9) / 2.5) * Math.PI) : 0);
    for (const { object, delay, size } of man.parts) object.scale.setScalar(Math.max(0.0001, pop((man.age - delay) / 0.5) * size));
    const sway = Math.sin(this.seconds * 1.3 + man.root.id) * 0.012;
    man.root.rotation.z = sway + Math.sin(this.seconds * 9) * 0.05 * joy;
    const hop = Math.abs(Math.sin(this.seconds * 9)) * 0.09 * joy;
    man.arms.forEach((arm, i) => {
      const side = i ? 1 : -1;
      const wave = i ? Math.sin(this.seconds * 11) * 0.42 * joy + joy * 0.35 : joy * 0.2;
      arm.rotation.z = side * (0.42 + wave + Math.sin(this.seconds * 1.6 + i) * 0.04);
    });
    const ground = this.field.heightAt(man.root.position.x, man.root.position.z);
    if (man.leaving > 0) man.leaving += dt;
    man.root.position.y += (ground + hop - man.leaving * 1.1 - man.root.position.y) * (1 - Math.exp(-18 * dt));
    this.settleBall(man.base, dt);
    this.settleBall(man.head, dt);
  }

  /** Takes in whatever has fallen down the page as far as this snow. */
  private receive() {
    if (!this.pictures || !deliveries.waiting.length) return;
    const now = performance.now();
    for (const delivery of deliveries.waiting.splice(0)) this.land(delivery, now - delivery.time > 400);
    const most = this.view.width < 700 ? 24 : 40;
    const lying = this.landings.filter(({ leaving }) => leaving === 0);
    lying.slice(0, Math.max(0, lying.length - most)).forEach((old) => (old.leaving = 0.001));
  }

  private land({ kind, x, y, scale, speed, turn }: Delivery, isOld: boolean) {
    const size = THREE.MathUtils.clamp(this.biggest / 0.66, 0.62, 1) * (0.74 + Math.random() * 0.2);
    const column = THREE.MathUtils.clamp(x, this.view.width * 0.04, this.view.width * 0.96);
    this.aim(column, Math.min(y, this.view.horizon - 20));
    const { origin, direction } = this.ray.ray;
    // Of a few places in line with where it fell, the emptiest
    let best = { z: 0, room: -1 };
    for (let i = 0; i < 7; i++) {
      const z = THREE.MathUtils.lerp(-4.6, this.view.frontZ - 0.1, Math.random());
      const acrossHere = this.across(z);
      const others = [...this.landings.map(({ position }) => position), ...this.snowmen.map(({ root }) => root.position)];
      const room = Math.min(9, ...others.map((at) => Math.hypot(at.x - acrossHere, at.z - z)));
      if (room > best.room) best = { z, room };
    }
    const { z } = best;
    const distance = (origin.z - z) / -direction.z;
    const position = origin.clone().addScaledVector(direction, distance);
    const pixels = this.view.height / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * distance);
    const landing: Landing = {
      kind,
      position,
      turn: turn.clone(),
      scale: scale / pixels,
      full: size,
      speed: new THREE.Vector3((speed.x / pixels) * 0.6, -Math.min(6, speed.y / pixels), 0),
      axis: new THREE.Vector3().randomDirection(),
      spin: 2 + Math.random() * 2,
      bounces: 0,
      lying: null,
      sunk: 0,
      leaving: 0,
    };
    if (isOld) {
      // It came down while nobody was looking
      landing.scale = size;
      landing.lying = this.lieDown(landing);
      landing.turn.copy(landing.lying);
      landing.speed.set(0, 0, 0);
      landing.sunk = 1;
      position.y = this.restingHeight(landing);
      this.field.press(position.x, position.z, 0.3 * size, 0.1 * size);
    }
    this.landings.push(landing);
  }

  /** The nearest way for it to lie, a little crooked. */
  private lieDown({ kind, turn }: Landing) {
    const { rest } = RECIPES[kind];
    const up = new THREE.Vector3(0, 1, 0);
    // Which of its own sides points up most? Presents and truffles land on their base, the rest on a flat side
    const side = rest === "flat" ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const now = side.clone().applyQuaternion(turn);
    if (rest === "flat" && now.y < 0) {
      side.negate();
      now.negate();
    }
    const tilt = up.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, 0.12 + Math.random() * 0.34)).normalize();
    return new THREE.Quaternion().setFromUnitVectors(now, tilt).multiply(turn);
  }

  private restingHeight({ kind, position, scale, sunk }: Landing) {
    return this.field.heightAt(position.x, position.z) + RECIPES[kind].reach * scale * (1 - sunk * 0.42) + 0.01;
  }

  private moveLandings(dt: number) {
    if (!this.pictures) return;
    const step = new THREE.Quaternion();
    for (const landing of this.landings) {
      const { position, speed, turn } = landing;
      landing.scale += (landing.full - landing.scale) * (1 - Math.exp(-3 * dt));
      if (landing.leaving > 0) {
        landing.leaving += dt;
        position.y -= dt * 0.35;
        continue;
      }
      const ground = this.restingHeight(landing);
      if (!landing.lying || landing.bounces < 3) {
        speed.y -= 7 * dt;
        position.addScaledVector(speed, dt);
        if (!landing.lying) turn.premultiply(step.setFromAxisAngle(landing.axis, landing.spin * dt));
        if (position.y < ground && speed.y < 0) {
          const hit = -speed.y;
          position.y = ground;
          landing.bounces++;
          landing.lying ??= this.lieDown(landing);
          this.field.press(position.x, position.z, 0.34 * landing.full, 0.14 * landing.full);
          if (landing.bounces === 1) this.burst(position, 16, 0.55);
          // Snow swallows most of the bounce
          speed.set(speed.x * 0.35, hit * (landing.bounces === 1 ? 0.26 : 0.12), speed.z * 0.35);
          if (landing.bounces === 3) speed.set(0, 0, 0);
        }
      } else {
        landing.sunk += (1 - landing.sunk) * (1 - Math.exp(-4 * dt));
        position.y += (ground - position.y) * (1 - Math.exp(-10 * dt));
      }
      if (landing.lying) turn.slerp(landing.lying, 1 - Math.exp(-9 * dt));
      // A snowball rolling past pushes it along
      for (const ball of [this.base, this.head]) {
        if (!ball || position.y > ball.lift * 2.4) continue;
        const away = new THREE.Vector3(position.x - ball.holder.position.x, 0, position.z - ball.holder.position.z);
        const gap = ball.radius * 0.9 + 0.16 * landing.scale - away.length();
        if (gap <= 0) continue;
        position.addScaledVector(away.setY(0).normalize(), gap);
        position.z = Math.min(position.z, this.view.frontZ + 0.2);
      }
    }
    this.landings = this.landings.filter(({ leaving }) => leaving < 1.4);
    this.pictures.show(this.landings);
  }

  private moveCrumbs(dt: number) {
    const { speed, age, floor } = this.crumbData;
    const { position } = this.crumbs.geometry.attributes;
    for (let i = 0; i < CRUMBS; i++) {
      if (age[i] > 1.6) {
        position.setY(i, -50);
        continue;
      }
      age[i] += dt;
      speed[i * 3 + 1] -= 5.2 * dt;
      let y = position.getY(i) + speed[i * 3 + 1] * dt;
      if (y < floor[i]) {
        y = floor[i];
        speed.fill(0, i * 3, i * 3 + 3);
      }
      position.setXYZ(i, position.getX(i) + speed[i * 3] * dt, y, position.getZ(i) + speed[i * 3 + 2] * dt);
    }
    position.needsUpdate = true;
  }

  update(dt: number) {
    this.seconds += dt;
    this.playDemo(dt);
    this.receive();
    this.moveLandings(dt);
    if (this.base) this.moveBall(this.base, dt);
    if (this.head) this.moveBall(this.head, dt);
    for (const man of this.snowmen) this.moveSnowman(man, dt);
    const gone = this.snowmen.filter(({ leaving }) => leaving > 1.6);
    gone.forEach(({ root }) => this.scene.remove(root));
    if (gone.length) this.snowmen = this.snowmen.filter((man) => !gone.includes(man));
    this.moveCrumbs(dt);
    this.field.update(dt);
    tickSnow(this.field.material, this.seconds);
    tickSnow(this.ballSnow, this.seconds);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.freeReflections();
    disposeScene(this.scene);
    this.ballShape.dispose();
    this.pebbleShape.dispose();
    releaseRenderer(this.renderer);
  }
}
