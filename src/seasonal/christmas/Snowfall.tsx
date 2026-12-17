import { useEffect, useRef } from "react";
import { settleOn, touch, visibleLedges, type Layer, type Ledge } from "./snow-engine";
import { crystal, flake, grain, lump, powder } from "./sprites";

interface Flake {
  x: number;
  y: number;
  /** 0 = far away, 1 = close to the viewer. */
  depth: number;
  size: number;
  fall: number;
  phase: number;
  sway: number;
  spin: number;
  alpha: number;
  isCrystal: boolean;
  sprite: HTMLCanvasElement;
  vx: number;
  vy: number;
}

type CrumbKind = "lump" | "grain" | "powder";

/** A piece of snow that has come off a card. */
interface Crumb {
  kind: CrumbKind;
  sprite: HTMLCanvasElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  life: number;
  age: number;
  phase: number;
  alpha: number;
  from: Layer | null;
  /** Moves with the page when scrolling. The hero is pinned, so its crumbs don't. */
  scrolls: boolean;
}

/** Snow that has come loose and is about to trickle off, so it pours instead of popping. */
interface Trickle {
  ledge: Ledge;
  layer: Layer;
  at: number;
  amount: number;
  vx: number;
  vy: number;
}

const MAX_CRUMBS = 1700;
const GRAVITY = 640;

/** Falling snow over the whole page, plus the snow that a cursor or finger brushes off the cards. */
const Snowfall = () => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const random = Math.random;
    const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
    const art = {
      sharp: [1, 2, 3, 4, 5].map((seed) => flake(seed, 0)),
      soft: [6, 7, 8].map((seed) => flake(seed, 0.55)),
      blurred: [9, 10].map((seed) => flake(seed, 1)),
      crystals: [1, 2, 3].map(crystal),
      powder: [1, 2, 3, 4, 5, 6].map(powder),
      lumps: [1, 2, 3, 4, 5, 6].map(lump),
      grain: [grain()],
    };
    const hero = document.getElementById("home");

    let width = 0;
    let height = 0;
    let ratio = 1;
    let flakes: Flake[] = [];
    const crumbs: Crumb[] = [];
    const trickles: Trickle[] = [];
    /** Where the cursor or finger is, where it was last frame, and how fast it moves in pixels per second. */
    const pointer = { x: -999, y: -999, lastX: -999, lastY: -999, vx: 0, vy: 0, size: 15 };

    const makeFlake = (): Flake => {
      const roll = random();
      const place = { x: random() * (width + 160) - 80, y: random() * (height + 160) - 80, vx: 0, vy: 0, phase: random() * 6.28 };
      if (roll < 0.035) {
        // Right in front of the lens: big and out of focus
        return { ...place, depth: 1.25, size: 26 + random() * 34, fall: 120 + random() * 50, sway: 20, spin: 0, alpha: 0.2, isCrystal: false, sprite: pick(art.blurred) };
      }
      if (roll < 0.1) {
        const depth = 0.6 + random() * 0.4;
        return { ...place, depth, size: 9 + random() * 9, fall: 48 + random() * 24, sway: 16, spin: (random() - 0.5) * 1.6, alpha: 0.85, isCrystal: true, sprite: pick(art.crystals) };
      }
      const depth = Math.pow(random(), 1.9);
      return {
        ...place,
        depth,
        size: 2 + depth * 9.5 + random() * 1.2,
        fall: 26 + depth * 74 + random() * 14,
        sway: 7 + depth * 15,
        spin: (random() - 0.5) * 1.4,
        alpha: 0.34 + depth * 0.6,
        isCrystal: false,
        sprite: pick(depth < 0.25 ? art.soft : art.sharp),
      };
    };

    const resize = () => {
      ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      const count = Math.round(Math.min(300, Math.max(90, (width * height) / 4300)));
      flakes = Array.from({ length: count }, (_, i) => flakes[i] ?? makeFlake());
    };

    /** Later sections slide up over the pinned hero, hiding its cards. */
    const isCovered = (layer: Layer, y: number) => isInHero(layer) && y > height - window.scrollY - 20;
    const isInHero = (layer: Layer) => hero?.contains(layer.root) ?? false;
    const isFaded = (layer: Layer) => Number(layer.root.parentElement?.style.opacity || 1) < 0.6;

    const addCrumb = (kind: CrumbKind, x: number, y: number, from: Layer | null, scrolls: boolean, vx: number, vy: number, size: number, life: number, alpha = 1) => {
      if (crumbs.length >= MAX_CRUMBS) return;
      const sprite = kind === "lump" ? pick(art.lumps) : kind === "powder" ? pick(art.powder) : art.grain[0];
      crumbs.push({
        kind, sprite, x, y, vx, vy, size, life, alpha, from, scrolls,
        angle: random() * 6.28,
        spin: (random() - 0.5) * (kind === "lump" ? 7 : 0.9),
        age: 0,
        phase: random() * 6.28,
      });
    };

    /** Runs the fingertip along the path it took this frame, in small steps so fast swipes miss nothing. */
    const brush = (dt: number) => {
      const { x, y, lastX, lastY, size } = pointer;
      pointer.lastX = x;
      pointer.lastY = y;
      if (x < -900) return;
      const isNew = lastX < -900;
      const [dx, dy] = isNew ? [0, 0] : [x - lastX, y - lastY];
      const smooth = 1 - Math.exp(-14 * dt);
      pointer.vx += (dx / Math.max(dt, 0.004) - pointer.vx) * smooth;
      pointer.vy += (dy / Math.max(dt, 0.004) - pointer.vy) * smooth;
      const steps = Math.min(40, Math.max(1, Math.ceil(Math.hypot(dx, dy) / (size * 0.5))));
      const ignore = (layer: Layer) => isCovered(layer, y) || isFaded(layer);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        for (const knock of touch(x - dx * (1 - t), y - dy * (1 - t), size, Math.abs(dx) < 0.5 ? 0 : dx, ignore)) {
          if (trickles.length > 90) break;
          trickles.push({ ...knock, vx: pointer.vx, vy: pointer.vy });
        }
      }
    };

    /** Lets loose snow run off the edge: a curtain of grains, a little powder and the odd clump. */
    const pour = (dt: number) => {
      const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
      for (let i = trickles.length - 1; i >= 0; i--) {
        const p = trickles[i];
        const going = p.amount * (1 - Math.exp(-4.5 * dt)) + 1.2 * dt;
        p.amount -= going;
        const { box } = p.layer;
        if (p.amount < 0.3 || !box) {
          trickles.splice(i, 1);
          continue;
        }
        const scrolls = !isInHero(p.layer);
        const zoom = box.width / p.ledge.width;
        const spot = () => box.left + box.width * Math.min(0.98, Math.max(0.02, p.at)) + (random() + random() + random() - 1.5) * 26;
        const top = box.top + 1;
        const push = clamp(p.vx * 0.22, 130);
        const lift = clamp(p.vy * 0.12, 70);
        const isLight = box.height < 120;
        const some = (chance: number) => Math.floor(chance) + (random() < chance % 1 ? 1 : 0);
        for (let n = some(going * (isLight ? 0.7 : 1.5)); n > 0; n--) {
          const heavy = random();
          addCrumb("grain", spot(), top - random() * 9 * zoom, p.layer, scrolls, push * (0.35 + random()) + (random() - 0.5) * 26, lift + random() * 26 - 10, 0.9 + heavy * heavy * heavy * 3.4, 1.1 + random() * 1.5, 0.55 + heavy * 0.45);
        }
        if (isLight) continue;
        for (let n = some(going * 0.075); n > 0; n--) {
          addCrumb("powder", spot(), top, p.layer, scrolls, push * 0.6 + (random() - 0.5) * 20, lift * 0.5 + 12 + random() * 22, 22 + random() * 34, 1.5 + random() * 1.5, 0.13);
        }
        for (let n = some(going * 0.022); n > 0; n--) {
          addCrumb("lump", spot(), top - 4, p.layer, scrolls, push * 0.7 + (random() - 0.5) * 20, lift * 0.5 + random() * 20, 2.6 + Math.pow(random(), 2.4) * 8.5, 2.4);
        }
      }
    };

    /** A lump landing on the next card down bursts, and some of it stays there. */
    const land = (c: Crumb, before: number, ledges: ReturnType<typeof visibleLedges>) => {
      for (const { ledge, layer, box } of ledges) {
        if (layer === c.from || c.x < box.left + 8 || c.x > box.right - 8) continue;
        const surface = box.top - 8 * ledge.scale;
        if (before > surface || c.y < surface || isCovered(layer, surface) || isFaded(layer)) continue;
        settleOn(ledge, (c.x - box.left) / box.width, 4 + c.size * c.size * 0.5);
        const burst = Math.round(4 + c.size * 0.8);
        for (let i = 0; i < burst; i++) {
          addCrumb("grain", c.x, surface, layer, c.scrolls, (random() - 0.5) * 150, -random() * 95, 1.1 + random() * 2.2, 0.5 + random() * 0.6, 0.9);
        }
        addCrumb("powder", c.x, surface, layer, c.scrolls, (random() - 0.5) * 30, -14, 16 + c.size * 2, 0.9 + random() * 0.6, 0.14);
        return true;
      }
      return false;
    };

    /** Fresh snow can be seen landing while a drift first builds up. */
    const gather = (ledges: ReturnType<typeof visibleLedges>, dt: number) => {
      for (const { ledge, layer, box } of ledges) {
        if (box.top < -30 || box.top > height + 20 || isCovered(layer, box.top) || isFaded(layer)) continue;
        const scrolls = !isInHero(layer);
        const span = box.width / 340;
        if (ledge.touchedAt === 0 && ledge.average < 0.8 && random() < 46 * span * dt) {
          const x = box.left + box.width * (0.05 + random() * 0.9);
          addCrumb("grain", x, box.top - 46 - random() * 50, layer, scrolls, (random() - 0.5) * 12, 50 + random() * 30, 1.4 + random() * 2.4, 0.75 + random() * 0.25, 0.95);
        }
      }
    };

    const onPointer = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.size = event.pointerType === "mouse" ? 14 : 21;
    };
    // Browsers stop sending pointer events once a finger starts scrolling the page
    const onTouch = (event: TouchEvent) => {
      pointer.x = event.touches[0].clientX;
      pointer.y = event.touches[0].clientY;
      pointer.size = 21;
    };
    const onLeave = () => {
      pointer.x = pointer.lastX = -999;
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") onLeave();
    };

    let frame = 0;
    let previous = performance.now();
    let previousScroll = window.scrollY;

    const draw = (image: HTMLCanvasElement, x: number, y: number, w: number, h: number, angle: number, alpha: number) => {
      const [cos, sin] = [Math.cos(angle) * ratio, Math.sin(angle) * ratio];
      ctx.setTransform(cos, sin, -sin, cos, x * ratio, y * ratio);
      ctx.globalAlpha = alpha;
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
      previous = now;
      const seconds = now / 1000;
      const scrolled = window.scrollY - previousScroll;
      previousScroll = window.scrollY;

      brush(dt);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // A slow breeze with the odd gust, plus gentle eddies that differ across the screen
      const gust = Math.pow(Math.max(0, Math.sin(seconds * 0.17)), 8) * 60;
      const breeze = 9 + Math.sin(seconds * 0.23) * 13 + Math.sin(seconds * 0.57 + 2) * 6 + gust;
      const drag = Math.exp(-2.1 * dt);
      // Full snowfall over the hero, softer over the sections people read
      const calm = 1 - 0.4 * Math.min(1, window.scrollY / height);

      const wind = { x: Math.max(-220, Math.min(220, pointer.vx * 0.12)), y: Math.max(-220, Math.min(220, pointer.vy * 0.12)) };

      for (const f of flakes) {
        const dx = f.x - pointer.x;
        const dy = f.y - pointer.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 170) {
          const pull = (1 - distance / 170) * (0.4 + f.depth);
          f.vx += (wind.x + ((dx - dy * 0.7) / (distance + 1)) * 30) * pull * dt * 5;
          f.vy += (wind.y + ((dy + dx * 0.7) / (distance + 1)) * 30) * pull * dt * 5;
        }
        f.vx *= drag;
        f.vy *= drag;
        const eddy = Math.sin(f.x * 0.005 + seconds * 0.45) + Math.cos(f.y * 0.007 - seconds * 0.35);
        // Flakes flutter: they drift sideways fastest as they slow their fall
        const flutter = seconds * (0.9 + f.depth * 0.5) + f.phase;
        const dxdt = breeze * (0.35 + f.depth) + eddy * 12 + Math.cos(flutter) * f.sway + f.vx;
        const dydt = f.fall * (0.9 + 0.16 * Math.sin(flutter * 2)) + eddy * 5 + f.vy;
        f.x += dxdt * dt;
        f.y += dydt * dt - scrolled * (0.1 + f.depth * 0.4);
        // Wrap around every side, so fast scrolling never leaves the sky empty
        if (f.y > height + 80) f.y = -80 + ((f.y - height - 80) % (height + 160));
        else if (f.y < -80) f.y = height + 80 - ((-80 - f.y) % (height + 160));
        if (f.x < -80) f.x = width + 78;
        else if (f.x > width + 80) f.x = -78;

        if (f.isCrystal) {
          const turn = 0.28 + 0.72 * Math.abs(Math.cos(seconds * 0.9 * f.spin + f.phase));
          draw(f.sprite, f.x, f.y, f.size * turn, f.size, seconds * f.spin + f.phase, f.alpha * calm * (0.55 + 0.45 * turn));
        } else {
          // Close flakes blur slightly along their path
          const stretch = 1 + f.depth * 0.22;
          const angle = f.depth > 0.5 ? Math.atan2(dydt, dxdt) : seconds * f.spin + f.phase;
          draw(f.sprite, f.x, f.y, f.size * stretch, f.size, angle, f.alpha * calm);
        }
      }
      const ledges = visibleLedges();
      pour(dt);
      gather(ledges, dt);

      for (let i = crumbs.length - 1; i >= 0; i--) {
        const c = crumbs[i];
        c.age += dt;
        if (c.scrolls) c.y -= scrolled;
        const before = c.y;
        const isLump = c.kind === "lump";
        // Heavy lumps drop, grains lag behind, powder hangs in the air
        const resist = isLump ? 0.35 : c.kind === "grain" ? 4.4 - Math.min(3, c.size * 0.85) : 2.6;
        const slow = Math.exp(-resist * dt);
        c.vy = (c.vy + GRAVITY * (isLump ? 1 : c.kind === "grain" ? 0.62 : 0.14) * dt) * slow;
        c.vx = c.vx * slow + (breeze * 1.3 + Math.sin(c.y * 0.022 + c.phase + seconds) * 30) * dt * (isLump ? 0.1 : 1.5);
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        if (c.age > c.life || c.y > height + 60 || (isLump && land(c, before, ledges))) {
          crumbs[i] = crumbs[crumbs.length - 1];
          crumbs.pop();
          continue;
        }
        const t = c.age / c.life;
        const fade = Math.min(1, (1 - t) * 2);
        if (isLump) {
          draw(c.sprite, c.x, c.y, c.size, c.size, c.angle + c.spin * c.age, Math.min(1, fade * 1.5));
          // Crumbles as it falls
          if (random() < dt * c.size * 1.9) {
            addCrumb("grain", c.x + (random() - 0.5) * c.size, c.y, c.from, c.scrolls, c.vx + (random() - 0.5) * 34, c.vy * 0.55, 1 + random() * 2, 0.6 + random() * 0.7, 0.85);
            if (random() < 0.16) addCrumb("powder", c.x, c.y, c.from, c.scrolls, c.vx * 0.4, c.vy * 0.3, 10 + c.size * 1.7, 0.8 + random() * 0.5, 0.2);
            c.size *= 0.985;
          }
        } else if (c.kind === "powder") {
          const size = c.size * (0.6 + Math.sqrt(t) * 1.5);
          draw(c.sprite, c.x, c.y, size * 0.9, size * 1.1, c.angle + c.spin * c.age, c.alpha * fade * Math.min(1, t * 8));
        } else {
          const speed = Math.hypot(c.vx, c.vy);
          draw(c.sprite, c.x, c.y, c.size * (1 + Math.min(1.6, speed / 170)), c.size, Math.atan2(c.vy, c.vx), c.alpha * fade);
        }
      }
      ctx.globalAlpha = 1;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });
    window.addEventListener("touchend", onLeave, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("touchend", onLeave);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="xmas-snowfall pointer-events-none fixed inset-0 z-40 h-full w-full" />;
};

export default Snowfall;
