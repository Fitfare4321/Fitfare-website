import { useEffect, useRef } from "react";
import { addLayer } from "./snow-engine";
import { CAP_ABOVE, CAP_SIDE, SAMPLES } from "./snow-gl";

interface Top {
  x: number;
  y: number;
  width: number;
  /** Pixels below `y`, for every pixel across. */
  drop: number[];
}

/**
 * Draws the title off-screen exactly where the page has it, and finds each letter's top edge.
 * Positions are relative to the title.
 */
function letterTops(title: HTMLElement): Top[] {
  const width = title.offsetWidth;
  const height = title.offsetHeight;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return [];
  const style = getComputedStyle(title);
  const origin = title.getBoundingClientRect();
  const fontSize = parseFloat(style.fontSize);
  const lineHeight = parseFloat(style.lineHeight);
  pen.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = pen.measureText("F");
  const capHeight = fontSize * 0.73;
  const tops: Top[] = [];

  const lines = [...title.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
  lines.forEach((line, row) => {
    const baseline = lineHeight * row + lineHeight / 2 + (ascent - descent) / 2;
    const text = line.textContent ?? "";
    for (let i = 0; i < text.length; i++) {
      if (!text[i].trim()) continue;
      const range = document.createRange();
      range.setStart(line, i);
      range.setEnd(line, i + 1);
      const box = range.getBoundingClientRect();
      pen.clearRect(0, 0, width, height);
      pen.fillText(text[i], box.left - origin.left, baseline);
      const { data } = pen.getImageData(0, 0, width, height);
      const columns: [number, number][] = [];
      for (let x = Math.max(0, Math.floor(box.left - origin.left - 4)); x < Math.min(width, box.right - origin.left + fontSize * 0.1); x++) {
        for (let y = Math.max(0, Math.floor(baseline - capHeight - 6)); y < baseline - capHeight * 0.72; y++) {
          if (data[(y * width + x) * 4 + 3] > 120) {
            columns.push([x, y]);
            break;
          }
        }
      }
      if (columns.length < fontSize * 0.08) continue;
      const top = Math.min(...columns.map(([, y]) => y));
      // Snow holds only where the letter is fairly level
      const level = columns.filter(([, y]) => y - top < fontSize * 0.04);
      tops.push({ x: level[0][0], y: top, width: level.length, drop: level.map(([, y]) => y - top) });
    }
  });
  return tops;
}

/** Snow resting on the letters of the hero title. */
const TitleSnow = () => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const holder = ref.current;
    const title = holder?.parentElement?.querySelector("h1");
    if (!holder || !title) return;
    let removers: (() => void)[] = [];
    let cancelled = false;

    const build = () => {
      if (cancelled) return;
      removers.forEach((remove) => remove());
      holder.replaceChildren();
      holder.style.left = `${title.offsetLeft}px`;
      holder.style.top = `${title.offsetTop}px`;
      const scale = Math.min(0.85, Math.max(0.36, parseFloat(getComputedStyle(title).fontSize) / 200));
      removers = letterTops(title).map((top, index) => {
        const root = document.createElement("div");
        root.style.cssText = `position:absolute;left:${top.x}px;top:${top.y}px;width:${top.width}px;height:24px`;
        const cap = document.createElement("canvas");
        cap.style.cssText = `position:absolute;max-width:none;left:${-CAP_SIDE}px;top:${-CAP_ABOVE}px;width:${top.width + CAP_SIDE * 2}px`;
        root.append(cap);
        holder.append(root);
        return addLayer({
          id: `title-${index}`,
          seed: index * 17 + 3,
          scale,
          strength: 0,
          delay: 1.2 + index * 0.12,
          layer: { root, cap, frost: null, ice: null },
          edge: () =>
            Float32Array.from({ length: SAMPLES }, (_, i) => top.drop[Math.round((i / (SAMPLES - 1)) * (top.drop.length - 1))]),
        });
      });
    };

    let timer: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => document.fonts.ready.then(build), 120);
    });
    observer.observe(title);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      observer.disconnect();
      removers.forEach((remove) => remove());
    };
  }, []);

  return <div ref={ref} aria-hidden="true" className="pointer-events-none absolute" />;
};

export default TitleSnow;
