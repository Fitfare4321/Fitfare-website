import { seededRandom } from "./random";

/** Height of the icicle canvas in CSS pixels. */
export const ICE_HEIGHT = 30;

/** Clear, tapering icicles in uneven clusters along a card's bottom edge. */
export function paintIcicles(canvas: HTMLCanvasElement, seed: number, width: number, radius: number, scale: number) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * ratio;
  canvas.height = ICE_HEIGHT * ratio;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const random = seededRandom(seed + 500);
  ctx.scale(ratio, ratio);

  const drawOne = (x: number, half: number, length: number) => {
    const lean = (random() - 0.5) * 1.2;
    const swell = 0.25 + random() * 0.25;
    ctx.beginPath();
    ctx.moveTo(x - half * 1.7, 0);
    ctx.bezierCurveTo(x - half, 1.4, x - half * 0.95, length * swell, x - half * 0.5, length * 0.62);
    ctx.quadraticCurveTo(x - half * 0.3 + lean, length * 0.9, x + lean, length);
    ctx.quadraticCurveTo(x + half * 0.3 + lean, length * 0.9, x + half * 0.5, length * 0.62);
    ctx.bezierCurveTo(x + half * 0.95, length * swell, x + half, 1.4, x + half * 1.7, 0);
    ctx.closePath();
    // Clear in the middle, bright at the sides, like a glass rod
    const glass = ctx.createLinearGradient(x - half, 0, x + half, 0);
    glass.addColorStop(0, "rgba(214,232,252,0.78)");
    glass.addColorStop(0.3, "rgba(120,158,206,0.34)");
    glass.addColorStop(0.68, "rgba(150,186,228,0.3)");
    glass.addColorStop(1, "rgba(232,243,255,0.82)");
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - half * 0.36, 1);
    ctx.quadraticCurveTo(x - half * 0.34, length * 0.5, x + lean * 0.6, length * 0.84);
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = Math.max(0.5, half * 0.3);
    ctx.stroke();
    // A bead of water at the tip
    ctx.beginPath();
    ctx.arc(x + lean, length - 0.5, Math.max(0.5, half * 0.28), 0, 7);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fill();
  };

  let x = radius * 0.8;
  const end = width - radius * 0.8;
  while (x < end) {
    x += (12 + random() * 70) * scale;
    const count = 2 + Math.floor(random() * 5);
    const peak = random() * count;
    for (let i = 0; i < count && x < end; i++) {
      const nearPeak = 1 - Math.min(1, Math.abs(i - peak) / 3);
      const length = (4 + nearPeak * nearPeak * (10 + random() * 9) + random() * 3) * scale;
      drawOne(x, (1.1 + length * 0.07 + random() * 0.5) * Math.sqrt(scale), Math.min(ICE_HEIGHT - 1, length));
      x += (4 + random() * 6) * scale;
    }
  }
}
