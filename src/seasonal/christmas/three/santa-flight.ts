import * as THREE from "three";
import { addReflections, createRenderer, disposeScene, glowTexture, releaseRenderer } from "./kit";
import { deliveries } from "./deliveries";
import { createMaterials, createReindeer, createSleigh, type Reindeer, type Sleigh } from "./santa-model";
import { pickTreat, TreatPictures, type Treat } from "./treats";

/** Seconds from the first speck in the distance to leaving the screen. */
const FLIGHT_SECONDS = 15;
/** When he is closest, as a share of that time. */
const CLOSEST = 0.6;
/** When he starts to speak, so "merry Christmas" comes as he passes right in front. */
export const SPEAK_AT = 6.5;
/** When each "ho" and word starts and ends in his recording. */
const WORDS = [[0.27, 0.56], [0.65, 0.88], [0.98, 1.75], [2.0, 2.4], [2.42, 2.8], [2.85, 3.3], [3.32, 3.95]];

/** The screen is always this many units tall at the distance where Santa passes. */
const VIEW_HEIGHT = 10;
const FOV = 34;
const CAMERA_Z = VIEW_HEIGHT / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const DUST = 1000;
/** The most treats in the air at once. */
const MOST_TREATS = 200;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

interface Falling extends Treat {
  speed: THREE.Vector3;
  /** It tumbles round this axis, this fast. */
  axis: THREE.Vector3;
  spin: number;
  /** The air holds light things back more. */
  fastest: number;
  age: number;
}

/** Santa's fly-past on a see-through canvas over the page. */
export class SantaFlight {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120);
  private team = new THREE.Group();
  private sleigh!: Sleigh;
  private sleighHolder = new THREE.Group();
  private reindeer: (Reindeer & { ahead: number; phase: number; holder: THREE.Group })[] = [];
  private reins: THREE.Line[] = [];
  private path = new THREE.CatmullRomCurve3();
  private pathLength = 1;
  private size = 1;
  private falling: Falling[] = [];
  private pictures!: TreatPictures;
  private scroll = 0;
  private isBlank = true;
  private spokeAt = Infinity;
  private dust: THREE.Points;
  private dustData = { speed: new Float32Array(DUST * 3), age: new Float32Array(DUST).fill(9), next: 0 };
  private freeReflections: () => void = () => undefined;
  private isBuilt = false;
  private time = -1;
  private direction = 1;
  private owed = 0;
  private closest = 0.7;
  private along = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = createRenderer(canvas);
    this.renderer.toneMappingExposure = 1.05;
    this.scene.fog = new THREE.Fog(0x05070d, CAMERA_Z + 12, CAMERA_Z + 46);

    const key = new THREE.DirectionalLight(0xfff0dc, 3);
    key.position.set(5, 9, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 4;
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 1, far: 40 });
    this.key = key;
    const rim = new THREE.DirectionalLight(0x86b4ff, 2.6);
    rim.position.set(-6, 5, -7);
    this.scene.add(key, key.target, rim, this.team);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DUST * 3), 3));
    geometry.setAttribute("look", new THREE.BufferAttribute(new Float32Array(DUST * 2), 2));
    this.dust = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: { map: { value: glowTexture() }, scale: { value: 1 } },
        vertexShader: `attribute vec2 look; varying vec2 vLook; uniform float scale;
          void main(){ vLook=look; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=look.x*scale/-p.z; }`,
        fragmentShader: `uniform sampler2D map; varying vec2 vLook;
          void main(){ float a=texture2D(map,gl_PointCoord).a; float core=smoothstep(.35,1.,a);
          gl_FragColor=vec4(mix(vec3(1.,.66,.26),vec3(1.,.97,.88),core),a*vLook.y); }`,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      })
    );
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  private key: THREE.DirectionalLight;

  /** Builds and warms everything up one piece per frame, so the page never stutters. Safe to call again. */
  async prepare() {
    if (this.isBuilt) return;
    this.isBuilt = true;
    this.freeReflections = addReflections(this.renderer, this.scene, 0.42);
    await nextFrame();
    const materials = createMaterials();
    this.sleigh = createSleigh(materials);
    // Models face +x; holders are steered with lookAt, which points +z forwards
    this.sleigh.root.rotation.y = -Math.PI / 2;
    this.sleighHolder.add(this.sleigh.root);
    this.team.add(this.sleighHolder);
    const places = [
      { ahead: 2.55, side: 0.36, phase: 0 },
      { ahead: 2.55, side: -0.36, phase: 1.1 },
      { ahead: 4.15, side: 0.34, phase: 2.3 },
      { ahead: 4.15, side: -0.34, phase: 3.1 },
      { ahead: 5.75, side: 0, phase: 4.2 },
    ];
    for (const [index, place] of places.entries()) {
      await nextFrame();
      const animal = createReindeer(materials, index === 4);
      const holder = new THREE.Group();
      animal.root.rotation.y = -Math.PI / 2;
      animal.root.position.set(place.side, 0.12, 0);
      animal.root.scale.setScalar(1.06);
      holder.add(animal.root);
      this.team.add(holder);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(14 * 3), 3));
      const rein = new THREE.Line(geometry, materials.rein);
      rein.frustumCulled = false;
      this.team.add(rein);
      this.reins.push(rein);
      this.reindeer.push({ ...place, ...animal, holder });
    }

    this.pictures = await TreatPictures.create(36);
    this.scene.add(this.pictures.group);

    this.direction = 1;
    this.resize();
    // Shaders first, then one unseen picture of each piece to load it onto the graphics card
    const pieces = [...this.team.children, this.pictures.group, this.dust];
    this.pictures.show([{ kind: 0, position: new THREE.Vector3(0, 50, 0), turn: new THREE.Quaternion(), scale: 1 }]);
    pieces.forEach((piece) => (piece.visible = false));
    for (const piece of pieces) {
      await nextFrame();
      piece.visible = true;
      await this.renderer.compileAsync(this.scene, this.camera);
      await nextFrame();
      this.renderer.render(this.scene, this.camera);
    }
    this.pictures.show([]);
    this.renderer.clear();
  }

  resize() {
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.position.set(0, 0, CAMERA_Z);
    this.camera.updateProjectionMatrix();
    (this.dust.material as THREE.ShaderMaterial).uniforms.scale.value = this.renderer.domElement.height;
    // Half the visible width where Santa passes
    const half = (VIEW_HEIGHT / 2) * this.camera.aspect;
    this.size = THREE.MathUtils.clamp(half * 0.125, 0.5, 1.05);
    const room = Math.max(half, 2.9);
    const d = this.direction;
    // Comes out of the distance, sweeps round, then glides past right in front of the visitor
    const points = [
      [room * 1.9, 9.5, -40],
      [room * 0.6, 6.4, -31],
      [-room * 0.95, 4, -20],
      [-room * 1.2, 2.2, -8.5],
      [-room * 0.72, 0.5, 1.2],
      [-room * 0.04, -0.15, 5.6],
      [room * 0.66, 1.1, 6],
      [room * 1.6, 3.6, 4.4],
      [room * 3, 7, 2.5],
    ].map(([x, y, z]) => new THREE.Vector3(x * d, y, z));
    this.path = new THREE.CatmullRomCurve3(points, false, "centripetal");
    this.path.arcLengthDivisions = 400;
    this.path.updateArcLengths();
    this.pathLength = this.path.getLength();
    const lengths = this.path.getLengths();
    this.closest = lengths[Math.round((5 / 8) * 400)] / this.pathLength;
  }

  start(direction: number) {
    this.direction = direction;
    this.time = 0;
    this.owed = 0;
    this.spokeAt = Infinity;
    this.scroll = window.scrollY;
    this.resize();
  }

  /** Moves his mouth and belly along with the recording. */
  speak() {
    this.spokeAt = this.time;
  }

  private get laugh() {
    const now = this.time - this.spokeAt;
    const word = WORDS.findIndex(([from, to]) => now > from && now < to);
    if (word < 0) return 0;
    const [from, to] = WORDS[word];
    return Math.sin(((now - from) / (to - from)) * Math.PI) ** 0.7 * (word < 3 ? 1 : 0.55);
  }

  /** How far along the path he is: quick in the distance, slow when he's right in front. */
  private progress(share: number) {
    const bend = (t: number, length: number, [a, b]: number[], [from, to]: number[]) =>
      a * (2 * t ** 3 - 3 * t ** 2 + 1) + from * length * (t ** 3 - 2 * t ** 2 + t) + b * (3 * t ** 2 - 2 * t ** 3) + to * length * (t ** 3 - t ** 2);
    return share < CLOSEST
      ? bend(share / CLOSEST, CLOSEST, [0, this.closest], [1.5, 0.42])
      : bend((share - CLOSEST) / (1 - CLOSEST), 1 - CLOSEST, [this.closest, 1], [0.42, 1.1]);
  }

  /** Where something `ahead` of the sleigh is, as a share of the path. */
  private place(holder: THREE.Object3D, share: number, ahead: number, bob: number) {
    const s = THREE.MathUtils.clamp(share + (ahead * this.size) / this.pathLength, 0, 1);
    const here = this.path.getPointAt(s);
    const next = this.path.getTangentAt(s);
    const later = this.path.getTangentAt(Math.min(1, s + 0.02));
    here.y += bob * this.size;
    holder.position.copy(here);
    holder.up.set(0, 1, 0);
    holder.lookAt(here.clone().add(next));
    // Leans into the turn
    const turn = new THREE.Vector3().crossVectors(next, later).y;
    holder.rotateZ(THREE.MathUtils.clamp(-turn * 5, -0.42, 0.42));
    holder.scale.setScalar(this.size);
  }

  /** Moves everything on. Returns false once Santa has gone and the last treat has landed in the footer. */
  update(dt: number) {
    if (this.time < 0) return false;
    this.time += dt;
    const t = this.time;
    const share = THREE.MathUtils.clamp(t / FLIGHT_SECONDS, 0, 1);
    const along = this.progress(share);
    this.along = along;
    const isFlying = share < 1;
    this.team.visible = isFlying;

    if (isFlying) {
      this.place(this.sleighHolder, along, 0, Math.sin(t * 2.1) * 0.07);
      for (const animal of this.reindeer) {
        this.place(animal.holder, along, animal.ahead, Math.sin(t * 2.1 - animal.ahead * 0.45) * 0.09 + 0.28);
        animal.run(t * 8.2 + animal.phase);
      }
      this.sleighHolder.updateMatrixWorld();
      const viewer = this.sleigh.root.worldToLocal(this.camera.position.clone());
      const towards = THREE.MathUtils.clamp(Math.atan2(viewer.z, viewer.x) / 1.2, -1, 1);
      this.sleigh.live(t, Math.abs(towards) < 0.15 ? Math.sign(towards || 1) * 0.15 : towards, this.laugh);
      this.drawReins();
      const { position } = this.sleighHolder;
      this.key.target.position.copy(position);
      this.key.position.copy(position).add(new THREE.Vector3(5, 9, 11));
      this.sprinkle(dt);
      this.throwTreats(dt);
    }
    this.moveDust(dt);
    const isAnyInSight = this.moveTreats(dt);
    // Treats far down the page fall on unseen, at no cost
    const isBlank = !isFlying && !isAnyInSight && t > FLIGHT_SECONDS + 2;
    if (!isBlank) this.renderer.render(this.scene, this.camera);
    else if (!this.isBlank) this.renderer.clear();
    this.isBlank = isBlank;
    if (isFlying || !isBlank || this.falling.length) return true;
    this.time = -1;
    return false;
  }

  private drawReins() {
    const from = this.sleigh.hand.getWorldPosition(new THREE.Vector3());
    const to = new THREE.Vector3();
    this.reindeer.forEach((animal, index) => {
      animal.holder.updateMatrixWorld();
      animal.collar.getWorldPosition(to);
      const { position } = this.reins[index].geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const s = i / (position.count - 1);
        const sag = Math.sin(s * Math.PI) * 0.16 * this.size;
        position.setXYZ(i, from.x + (to.x - from.x) * s, from.y + (to.y - from.y) * s - sag, from.z + (to.z - from.z) * s);
      }
      position.needsUpdate = true;
    });
  }

  /** Stardust streaming off the runners. */
  private sprinkle(dt: number) {
    const { speed, age } = this.dustData;
    const { position } = this.dust.geometry.attributes;
    const tail = this.sleigh.tail.getWorldPosition(new THREE.Vector3());
    const back = this.path.getTangentAt(0.5).set(0, 0, -1).applyQuaternion(this.sleighHolder.quaternion);
    for (let n = Math.min(20, Math.round(330 * dt + Math.random())); n > 0; n--) {
      const i = this.dustData.next;
      this.dustData.next = (i + 1) % DUST;
      const spread = () => (Math.random() + Math.random() - 1) * this.size;
      position.setXYZ(i, tail.x + spread() * 0.9, tail.y + spread() * 0.6, tail.z + spread() * 0.9);
      speed[i * 3] = back.x * Math.random() * 1.6 + spread() * 0.9;
      speed[i * 3 + 1] = back.y + spread() * 0.9 - 0.15;
      speed[i * 3 + 2] = back.z * Math.random() * 1.6 + spread() * 0.9;
      age[i] = Math.random() * 0.3;
    }
  }

  private moveDust(dt: number) {
    const { speed, age } = this.dustData;
    const { position, look } = this.dust.geometry.attributes;
    const slow = Math.exp(-1.2 * dt);
    for (let i = 0; i < DUST; i++) {
      age[i] += dt;
      const life = 1.6 + (i % 13) * 0.16;
      const left = Math.max(0, 1 - age[i] / life);
      speed[i * 3] *= slow;
      speed[i * 3 + 1] = speed[i * 3 + 1] * slow - 0.32 * dt;
      speed[i * 3 + 2] *= slow;
      position.setXYZ(i, position.getX(i) + speed[i * 3] * dt, position.getY(i) + speed[i * 3 + 1] * dt, position.getZ(i) + speed[i * 3 + 2] * dt);
      const twinkle = 0.55 + 0.45 * Math.sin(age[i] * 17 + i);
      look.setXY(i, this.size * (0.2 + (i % 7) * 0.05) * (0.4 + left * 0.6), left * twinkle);
    }
    position.needsUpdate = look.needsUpdate = true;
  }

  /** Presents, chocolate and sweets tumble out of the sack all the while he's near. */
  private throwTreats(dt: number) {
    const { position } = this.sleighHolder;
    const reach = (VIEW_HEIGHT / 2) * this.camera.aspect * ((CAMERA_Z - position.z) / CAMERA_Z);
    if (position.z < -13 || Math.abs(position.x) > reach * 1.15) return;
    // Narrow screens keep them closer together, so they don't fly off the sides
    const spread = Math.min(5.5, (VIEW_HEIGHT / 2) * this.camera.aspect * 1.1);
    this.owed += dt * (20 + Math.min(1, this.camera.aspect / 1.6) * 10);
    const sack = this.sleigh.root.localToWorld(new THREE.Vector3(-0.65, 1.6, 0));
    const ahead = this.path.getTangentAt(this.along);
    while (this.owed >= 1 && this.falling.length < MOST_TREATS) {
      this.owed--;
      const kind = pickTreat();
      const random = (most: number) => (Math.random() + Math.random() - 1) * most;
      this.falling.push({
        kind,
        position: sack.clone().add(new THREE.Vector3(random(0.4), random(0.2), random(0.4)).multiplyScalar(this.size)),
        turn: new THREE.Quaternion().random(),
        scale: this.size * THREE.MathUtils.lerp(0.62, 0.92, Math.random()) * (kind < 5 ? 0.92 : 1.12),
        speed: ahead.clone().multiplyScalar(1.6 + Math.random() * 1.4).add(new THREE.Vector3(random(spread) - position.x * 0.35 * (5.5 - spread) * 0.3, 1.4 + Math.random() * 3.4, random(2.6))),
        axis: new THREE.Vector3().randomDirection(),
        spin: 1.2 + Math.random() * 3.4,
        fastest: 4.4 + Math.random() * 2.2,
        age: 0,
      });
    }
  }

  /**
   * Treats belong to the page, not the screen: they fall past every section, also while the visitor scrolls,
   * until they reach the footer. Returns whether any are in sight.
   */
  private moveTreats(dt: number) {
    const { falling } = this;
    const scrolled = window.scrollY - this.scroll;
    this.scroll = window.scrollY;
    if (!falling.length) {
      this.pictures.show([]);
      return false;
    }
    const [width, height] = [document.documentElement.clientWidth, window.innerHeight];
    const footer = document.getElementById("footer")?.getBoundingClientRect().top ?? document.documentElement.scrollHeight - window.scrollY;
    const end = footer < height ? Math.max(footer, deliveries.snowLine) : footer;
    const step = new THREE.Quaternion();
    const inSight: Treat[] = [];
    this.falling = falling.filter((treat) => {
      const { position, speed, turn, axis } = treat;
      const pixels = ((height / VIEW_HEIGHT) * CAMERA_Z) / (CAMERA_Z - position.z);
      position.y += scrolled / pixels;
      treat.age += dt;
      speed.y = Math.max(-treat.fastest, speed.y - 7.5 * dt);
      const slow = Math.exp(-0.75 * dt);
      speed.x *= slow;
      speed.z *= slow;
      position.addScaledVector(speed, dt);
      // Far below the screen nobody sees them, so they hurry: the next visit waits for the last one to land
      if (height / 2 - position.y * pixels > height * 1.6) position.y += (speed.y * 4 * dt * (CAMERA_Z - position.z)) / CAMERA_Z;
      position.x += Math.sin(treat.age * 2.1 + treat.spin * 5) * 0.22 * dt;
      position.z = Math.min(position.z, 7.5);
      turn.premultiply(step.setFromAxisAngle(axis, treat.spin * dt));
      const x = width / 2 + position.x * pixels;
      const y = height / 2 - position.y * pixels;
      if (y > end) {
        deliveries.add({ kind: treat.kind, x, y, scale: treat.scale * pixels, speed: { x: speed.x * pixels, y: -speed.y * pixels }, turn });
        return false;
      }
      if (y > -120 && y < height + 120) inSight.push(treat);
      return true;
    });
    this.pictures.show(inSight);
    return inSight.length > 0;
  }

  dispose() {
    this.freeReflections();
    disposeScene(this.scene);
    releaseRenderer(this.renderer);
  }
}
