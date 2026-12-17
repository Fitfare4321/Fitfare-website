import { seededRandom } from "./random";

type Noise = (x: number, y: number) => number;

/** Smooth 2D noise between 0 and 1, with finer detail layered on top. */
function cloudNoise(seed: number): Noise {
  const random = seededRandom(seed);
  const size = 64;
  const grid = Float32Array.from({ length: size * size }, random);
  const single: Noise = (x, y) => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - ix, y - iy].map((t) => t * t * (3 - 2 * t));
    const at = (cx: number, cy: number) => grid[((cy % size) + size) % size * size + (((cx % size) + size) % size)];
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
    return top + (bottom - top) * fy;
  };
  return (x, y) => single(x, y) * 0.53 + single(x * 2.1 + 9, y * 2.1) * 0.27 + single(x * 4.3, y * 4.3 + 5) * 0.2;
}

/** Builds a picture pixel by pixel. x and y run from -1 to 1; returns [brightness 0-1, blueness 0-1, opacity 0-1]. */
function pixels(size: number, shade: (x: number, y: number) => [number, number, number]) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [light, blue, alpha] = shade(((x + 0.5) / size) * 2 - 1, ((y + 0.5) / size) * 2 - 1);
      const i = (y * size + x) * 4;
      image.data[i] = 255 * light * (1 - blue * 0.3);
      image.data[i + 1] = 255 * light * (1 - blue * 0.16);
      image.data[i + 2] = 255 * Math.min(1, light * (1 + blue * 0.06));
      image.data[i + 3] = 255 * Math.min(1, Math.max(0, alpha));
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

const ease = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** A falling flake: an uneven, feathery clump. `blur` from 0 (in focus) to 1 (far out of focus). */
export const flake = (seed: number, blur: number) => {
  const noise = cloudNoise(seed);
  return pixels(24, (x, y) => {
    const reach = Math.hypot(x, y) + (noise(x * 2.4 + 8, y * 2.4 + 8) - 0.5) * 0.5 * (1 - blur * 0.7);
    return [1, 0.15, ease(0.92, 0.2 - blur * 0.2, reach)];
  });
};

/** A wisp of powder hanging in the air. */
export const powder = (seed: number) => {
  const noise = cloudNoise(seed);
  return pixels(112, (x, y) => {
    const warp = noise(x * 1.7 + 3, y * 1.7 + 3) - 0.5;
    const density = noise(x * 2.6 + warp * 2 + 12, y * 2.6 - warp * 2 + 12);
    const fade = ease(1, 0.1, Math.hypot(x, y) + warp * 0.5);
    return [1, 0.22, ease(0.3, 0.85, density) * fade];
  });
};

/** A broken-off lump of snow, lit from the upper left. */
export const lump = (seed: number) => {
  const noise = cloudNoise(seed);
  return pixels(72, (x, y) => {
    const angle = Math.atan2(y, x);
    const edge = 0.5 + noise(Math.cos(angle) * 1.5 + 5, Math.sin(angle) * 1.5 + 5) * 0.62 - 0.1;
    const reach = Math.hypot(x, y * 1.12) / edge;
    const bump = (noise(x * 4 + 1.2 + 9, y * 4 + 1.2 + 9) - noise(x * 4 + 9, y * 4 + 9)) * 0.6;
    const depth = Math.sqrt(Math.max(0, 1 - reach * reach));
    const light = Math.max(0, (-x * 0.5 - y * 0.72) / edge + depth * 0.5 + bump);
    return [Math.min(1, 0.76 + light * 0.26), (1 - Math.min(1, light)) * 0.75, ease(1.06, 0.78, reach + (noise(x * 12, y * 12) - 0.5) * 0.2)];
  });
};

export const grain = () => pixels(16, (x, y) => [1, 0.08, ease(1, 0.15, Math.hypot(x, y))]);

/** A delicate six-armed crystal, only ever seen small and up close. */
export const crystal = (seed: number) => {
  const random = seededRandom(seed);
  const branches = Array.from({ length: 4 }, (_, i) => [0.28 + i * 0.18 + random() * 0.06, 0.12 + random() * 0.2]);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.translate(48, 48);
  ctx.lineCap = "round";
  const reach = 42;
  for (const [width, colour] of [[4.5, "rgba(200,224,255,0.16)"], [1.5, "rgba(255,255,255,0.92)"]] as const) {
    ctx.strokeStyle = colour;
    for (let arm = 0; arm < 6; arm++) {
      const a = (arm * Math.PI) / 3;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
      ctx.stroke();
      ctx.lineWidth = width * 0.75;
      for (const [at, length] of branches) {
        for (const side of [-1, 1]) {
          const b = a + (side * Math.PI) / 3;
          const [x, y] = [Math.cos(a) * reach * at, Math.sin(a) * reach * at];
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(b) * reach * length, y + Math.sin(b) * reach * length);
          ctx.stroke();
        }
      }
    }
  }
  return canvas;
};
