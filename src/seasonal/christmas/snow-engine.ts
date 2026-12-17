import { paintIcicles } from "./icicles";
import { seededRandom, smoothNoise } from "./random";
import { SAMPLES, paintCap, paintFrost } from "./snow-gl";

/**
 * The snow itself. Keeps a depth profile for every ledge: it builds up flake by flake and only comes
 * off where a cursor or finger goes through it. What is left slumps to a natural slope, then slowly fills in.
 */

/** One place where a ledge's snow is drawn. Hero cards repeat, so a ledge can have two. */
export interface Layer {
  root: HTMLElement;
  cap: HTMLCanvasElement;
  frost: HTMLCanvasElement | null;
  ice: HTMLCanvasElement | null;
  isVisible: boolean;
  box: DOMRect | null;
}

export interface Ledge {
  id: string;
  seed: number;
  scale: number;
  strength: number;
  layers: Set<Layer>;
  width: number;
  height: number;
  radius: number;
  below: number;
  customEdge?: (width: number) => Float32Array;
  edge: Float32Array;
  /** Depth of a fully built-up drift, in pixels. */
  full: Float32Array;
  /** Depth right now, in pixels. */
  depth: Float32Array;
  rate: Float32Array;
  average: number;
  startAt: number;
  /** When it was last touched. */
  touchedAt: number;
  tilt: number;
  grow: number;
  drawnGrow: number;
  needsCap: boolean;
  needsFrost: boolean;
  /** Average depth when the cap was last drawn, and when that was. */
  drawnAverage: number;
  lastPaint: number;
}

/** Snow knocked off a ledge. */
export interface Knock {
  ledge: Ledge;
  layer: Layer;
  /** Position across the ledge, 0 to 1. */
  at: number;
  /** Square pixels of snow. */
  amount: number;
}

const ledges = new Map<string, Ledge>();
const layerOwners = new WeakMap<Element, { ledge: Ledge; layer: Layer }>();
const isStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Snow can be piled this much deeper than it settles by itself. */
const HEAP = 1.7;
function shape(ledge: Ledge) {
  const { width, radius, scale, seed } = ledge;
  const random = seededRandom(seed);
  const broad = smoothNoise(random);
  const medium = smoothNoise(random);
  const patch = smoothNoise(random);
  ledge.edge = ledge.customEdge?.(width) ?? new Float32Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    const x = (i / (SAMPLES - 1)) * width;
    const inset = Math.min(x, width - x);
    let hold = 1;
    if (!ledge.customEdge) {
      // Rounded corner: the ledge drops away, and snow can't hold where it gets steep
      if (inset < radius) ledge.edge[i] = radius - Math.sqrt(Math.max(0, radius * radius - (radius - inset) ** 2));
      const t = Math.min(1, Math.max(0, (inset / radius - 0.03) / 0.75));
      hold = Math.pow(Math.sin((t * Math.PI) / 2), 0.75);
    } else {
      hold = Math.pow(Math.sin(Math.PI * (i / (SAMPLES - 1))), 0.45);
    }
    ledge.full[i] = (9.5 + broad(x / (88 * scale)) * 12 + medium(x / (27 * scale)) * 4.5) * scale * hold;
    ledge.rate[i] = 0.2 + patch(x / (34 * scale)) * 0.42;
  }
  ledge.needsCap = true;
}

function measure(ledge: Ledge, layer: Layer) {
  const width = layer.root.offsetWidth;
  const height = layer.root.offsetHeight;
  if (!width || !height) return;
  const corner = parseFloat(getComputedStyle(layer.root).borderTopLeftRadius) || 0;
  ledge.width = width;
  ledge.height = height;
  ledge.radius = Math.max(6, Math.min(corner, height / 2, width / 2));
  ledge.below = Math.ceil(26 + (ledge.customEdge ? 24 : ledge.radius * 0.9));
  shape(ledge);
  ledge.needsFrost = true;
  for (const each of ledge.layers) {
    each.cap.style.height = `${ledge.below + 40}px`;
    if (each.ice) paintIcicles(each.ice, ledge.seed, width, ledge.radius, ledge.scale);
  }
}

const sizes = new WeakMap<Element, ReturnType<typeof setTimeout>>();
let resizeObserver: ResizeObserver | null = null;
let viewObserver: IntersectionObserver | null = null;

function observers() {
  // Wait until a resizing card has stopped; until then its snow just stretches with it
  resizeObserver ??= new ResizeObserver((entries) => {
    for (const { target } of entries) {
      clearTimeout(sizes.get(target));
      sizes.set(
        target,
        setTimeout(() => {
          const owner = layerOwners.get(target);
          if (!owner) return;
          const { ledge, layer } = owner;
          if (layer.root.offsetWidth !== ledge.width || layer.root.offsetHeight !== ledge.height) measure(ledge, layer);
        }, 140)
      );
    }
  });
  viewObserver ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const owner = layerOwners.get(entry.target);
        if (owner) owner.layer.isVisible = entry.isIntersecting;
      }
    },
    { rootMargin: "60px" }
  );
  return [resizeObserver, viewObserver];
}

export interface LayerOptions {
  id: string;
  seed: number;
  scale: number;
  strength: number;
  /** Seconds before it starts to settle. */
  delay: number;
  layer: Pick<Layer, "root" | "cap" | "frost" | "ice">;
  /** Shape of the ledge, for anything that isn't a rounded card: pixels below the top, per sample. */
  edge?: (width: number) => Float32Array;
}

export function addLayer({ id, seed, scale, strength, delay, layer: parts, edge }: LayerOptions) {
  let ledge = ledges.get(id);
  if (!ledge) {
    const array = () => new Float32Array(SAMPLES);
    ledge = {
      id, seed: (seed % 97) + 1, scale, strength, customEdge: edge,
      layers: new Set(), width: 0, height: 0, radius: 0, below: 40,
      edge: array(), full: array(), depth: array(), rate: array(),
      average: 0, startAt: performance.now() + delay * 1000, touchedAt: 0, tilt: 0, grow: 0, drawnGrow: -1, needsCap: true, needsFrost: true, drawnAverage: -1, lastPaint: 0,
    };
    ledges.set(id, ledge);
  }
  const owner = ledge;
  const layer: Layer = { ...parts, isVisible: false, box: null };
  owner.layers.add(layer);
  layerOwners.set(layer.root, { ledge: owner, layer });
  measure(owner, layer);
  observers().forEach((observer) => observer.observe(layer.root));
  if (ledges.size === 1) start();
  return () => {
    owner.layers.delete(layer);
    observers().forEach((observer) => observer.unobserve(layer.root));
    if (owner.layers.size === 0) ledges.delete(id);
    if (ledges.size === 0) cancelAnimationFrame(frame);
  };
}

/** Snow can't stay on a card that is leaning over, so it thins out. Degrees from level. */
export function setTilt(id: string, degrees: number) {
  const ledge = ledges.get(id);
  if (ledge) ledge.tilt = degrees;
}

/** Snow landing on a ledge, e.g. from the card above. `at` is 0 to 1 across it, `amount` in square pixels. */
export function settleOn(ledge: Ledge, at: number, amount: number) {
  const centre = at * (SAMPLES - 1);
  const step = ledge.width / (SAMPLES - 1);
  for (let i = Math.max(0, Math.ceil(centre - 6)); i <= Math.min(SAMPLES - 1, centre + 6); i++) {
    const near = Math.cos(((i - centre) / 6) * (Math.PI / 2)) ** 2;
    ledge.depth[i] = Math.min(ledge.full[i] * HEAP, ledge.depth[i] + (amount / (6 * step)) * near);
  }
  ledge.needsCap = true;
}

/**
 * A fingertip at this point of the screen, moving in `direction`. It scoops out only the snow it really
 * touches, pushes part of it ahead, and reports the rest as knocked off.
 */
export function touch(x: number, y: number, size: number, direction: number, ignore: (layer: Layer) => boolean): Knock[] {
  const knocks: Knock[] = [];
  for (const ledge of ledges.values()) {
    if (ledge.average < 0.02) continue;
    for (const layer of ledge.layers) {
      const { box } = layer;
      if (!layer.isVisible || !box || x < box.left - size || x > box.right + size) continue;
      if (y < box.top - 45 || y > box.top + ledge.radius + size + 12 || ignore(layer)) continue;
      const zoom = box.width / ledge.width;
      const step = (ledge.width / (SAMPLES - 1)) * zoom;
      const first = Math.max(0, Math.ceil((x - size - box.left) / step));
      const last = Math.min(SAMPLES - 1, Math.floor((x + size - box.left) / step));
      let amount = 0;
      let middle = 0;
      for (let i = first; i <= last; i++) {
        const reach = Math.sqrt(Math.max(0, size * size - (box.left + i * step - x) ** 2));
        const base = box.top + ledge.edge[i] * zoom;
        const depth = ledge.depth[i] * zoom;
        // The snow hangs a few pixels over the front of the card
        if (y - reach > base + 5 || y + reach < base - depth) continue;
        const crumbs = ledge.full[i] * (0.08 + ledge.rate[i] * 0.5);
        const left = Math.max(Math.min(crumbs, ledge.depth[i]), (base - (y + reach)) / zoom);
        if (left >= ledge.depth[i]) continue;
        const gone = (ledge.depth[i] - left) * 0.6; // gives way over a few frames, not in one
        ledge.depth[i] -= gone;
        amount += gone * (step / zoom);
        middle += gone * (step / zoom) * i;
      }
      if (amount < 0.4) continue;
      ledge.touchedAt = performance.now();
      ledge.needsCap = true;
      const at = middle / amount / (SAMPLES - 1);
      const pushed = direction === 0 ? 0 : 0.32;
      const ahead = at + (Math.sign(direction) * (size + 7)) / box.width;
      if (pushed && ahead > 0.03 && ahead < 0.97) settleOn(ledge, ahead, amount * pushed);
      knocks.push({ ledge, layer, at, amount: amount * (1 - pushed) });
    }
  }
  return knocks;
}

/** Ledges with snow that can be seen right now. */
export function visibleLedges() {
  const found: { ledge: Ledge; layer: Layer; box: DOMRect }[] = [];
  for (const ledge of ledges.values()) {
    if (ledge.average < 0.02 || ledge.customEdge) continue;
    for (const layer of ledge.layers) if (layer.isVisible && layer.box) found.push({ ledge, layer, box: layer.box });
  }
  return found;
}

let frame = 0;
let previous = 0;

function start() {
  previous = performance.now();
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(tick);
}

/** Steepest slope loose snow holds. Anything steeper slides down into the dip. */
const REPOSE = 0.42;

function settle(ledge: Ledge, now: number, dt: number) {
  const { depth, full, rate } = ledge;
  const isLeaning = ledge.tilt > 16;
  const sinceTouch = now - ledge.touchedAt;
  // A first fall builds quickly. After a touch it waits a moment, then eases back in
  const speed = ledge.touchedAt === 0 ? 1 : 0.34 * Math.min(1, Math.max(0, (sinceTouch - 2200) / 2500));
  let total = 0;
  let whole = 0;
  let isChanging = ledge.touchedAt > 0 && sinceTouch < 1500;
  for (let i = 0; i < SAMPLES; i++) {
    if (isLeaning) depth[i] *= Math.exp(-2.5 * dt);
    else if (depth[i] < full[i]) depth[i] = Math.min(full[i], depth[i] + rate[i] * speed * (1.06 * full[i] - depth[i]) * dt);
    else depth[i] += (full[i] - depth[i]) * Math.min(1, dt * 0.05);
    if (Math.abs(depth[i] - full[i]) > 0.02) isChanging = true;
    total += depth[i];
    whole += full[i];
  }
  if (ledge.touchedAt > 0) {
    const limit = (ledge.width / (SAMPLES - 1)) * REPOSE;
    const give = Math.min(0.45, dt * 16);
    for (let pass = 0; pass < 5; pass++) {
      for (let k = 1; k < SAMPLES; k++) {
        const i = pass % 2 ? SAMPLES - k : k; // both ways, so it never drifts to one side
        const drop = depth[i] - depth[i - 1];
        // The resting shape may be steeper than this near the corners; leave that alone
        const allowed = Math.max(limit, Math.abs(full[i] - full[i - 1]) * 1.1);
        const over = Math.abs(drop) - allowed;
        if (over <= 0) continue;
        const move = Math.sign(drop) * over * 0.5 * give;
        depth[i] -= move;
        depth[i - 1] += move;
      }
    }
  }
  ledge.average = whole ? total / whole : 0;
  if (isChanging) ledge.needsCap = true;
}

function tick(now: number) {
  frame = requestAnimationFrame(tick);
  const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
  previous = now;
  const still = isStill();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  let sharpened = 0;
  let painted = 0;
  let grown = 0;

  for (const ledge of ledges.values()) {
    if (now < ledge.startAt || !ledge.width) continue;
    if (still) {
      ledge.depth.set(ledge.full);
      ledge.average = 1;
      ledge.grow = 1;
    } else {
      for (const layer of ledge.layers) layer.box = layer.isVisible ? layer.root.getBoundingClientRect() : null;
      settle(ledge, now, dt);
      ledge.grow = Math.min(1, ledge.grow + dt / 7);
    }

    const layers = [...ledge.layers];
    if (!layers.some((layer) => layer.isVisible)) continue;
    // Building up is slow: redraw once there is a difference to see, a few cards per frame
    const changed = Math.abs(ledge.average - ledge.drawnAverage) * 22 * ledge.scale * ratio;
    const isDue = now - ledge.touchedAt < 1500 || (painted < 2 && (changed > 0.22 || now - ledge.lastPaint > 700));
    if (ledge.needsCap && isDue) {
      painted++;
      ledge.lastPaint = now;
      ledge.drawnAverage = ledge.average;
      ledge.needsCap = false;
      paintCap(ledge, ratio, layers.map((layer) => layer.cap));
    }

    const frosts = layers.flatMap((layer) => layer.frost ?? []);
    if (!frosts.length) continue;
    const isGrown = ledge.grow >= 1;
    const due = isGrown ? ledge.needsFrost || ledge.drawnGrow < 1 : grown < 2 && ledge.grow - ledge.drawnGrow > 0.011;
    // The final, sharp picture is the expensive one: at most one per frame
    if (!due || (isGrown && sharpened++ > 0)) continue;
    grown++;
    ledge.needsFrost = false;
    ledge.drawnGrow = ledge.grow;
    const grow = 1 - Math.pow(1 - ledge.grow, 2.2);
    paintFrost({ ...ledge, grow }, isGrown ? Math.min(ratio, 1.5) : 0.8, frosts);
  }
}
