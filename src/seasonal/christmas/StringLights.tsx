import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import "./christmas.css";

/** Glass globes: glow colour, then the glass from lit centre to dark rim. */
const GLOBES = [
  { glow: "255 72 60", glass: "#ffd9cf, #ff6f5e 38%, #d81f2a 72%, #7d0a1c" },
  { glow: "255 186 84", glass: "#fffaf0, #ffdf9a 38%, #f5a524 72%, #8f4d06" },
  { glow: "40 214 130", glass: "#dcffe9, #58e79b 38%, #0fa35e 72%, #04522f" },
  { glow: "255 222 170", glass: "#ffffff, #fff1d2 42%, #f6cd86 74%, #94692c" },
  { glow: "78 156 255", glass: "#e2f0ff, #7db8ff 38%, #2a72ea 72%, #0c2f7d" },
];

const PIN_Y = 6;

interface Point {
  x: number;
  y: number;
}

/** One wire hung in swags, and evenly spaced points along it. */
function hang(width: number, swagWidth: number, sag: number, gap: number, offset: number) {
  const swags = Math.max(1, Math.round(width / swagWidth));
  const span = width / swags;
  const points: Point[] = [];
  let wire = "";
  for (let s = offset ? -1 : 0; s < swags; s++) {
    const from = (s + offset) * span;
    // Each swag hangs a little differently, so the string doesn't look stamped
    const depth = sag * (0.86 + 0.28 * Math.abs(Math.sin(s * 2.4 + offset * 5)));
    wire += `M${from} ${PIN_Y}Q${from + span / 2} ${PIN_Y + depth * 2} ${from + span} ${PIN_Y}`;
    const count = Math.max(3, Math.round(span / gap));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const x = from + span * t;
      if (x > -20 && x < width + 20) points.push({ x, y: PIN_Y + depth * 4 * t * (1 - t) });
    }
  }
  return { wire, points };
}

/**
 * Round glass globes on a front wire with tiny fairy lights twinkling behind.
 * Only exists while near the screen, so strings further down the page cost nothing.
 */
const StringLights = ({ className = "" }: { className?: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [isNear, setIsNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const resize = new ResizeObserver(() => setWidth(el.clientWidth));
    const near = new IntersectionObserver(([entry]) => setIsNear(entry.isIntersecting), { rootMargin: "200px" });
    resize.observe(el);
    near.observe(el);
    return () => {
      resize.disconnect();
      near.disconnect();
    };
  }, []);

  const { front, back } = useMemo(() => {
    const isSmall = width < 640;
    return {
      front: hang(width, isSmall ? 300 : 420, isSmall ? 30 : 40, isSmall ? 50 : 60, 0),
      back: hang(width, isSmall ? 300 : 420, isSmall ? 44 : 58, 24, 0.5),
    };
  }, [width]);

  return (
    <div ref={ref} aria-hidden="true" className={`xmas-lights pointer-events-none absolute inset-x-0 h-32 ${className}`}>
      {width > 0 && isNear && (
        <div className="xmas-lights-drop absolute inset-0">
          <svg width={width} height="128" className="absolute inset-0 overflow-visible" fill="none">
            <path d={back.wire} stroke="#3a2f22" strokeWidth="1" />
            <path d={front.wire} stroke="#0c1512" strokeWidth="3" />
            <path d={front.wire} stroke="#41584c" strokeWidth="1" />
          </svg>
          {back.points.map((point, i) => (
            <span
              key={i}
              className="xmas-fairy absolute"
              style={{ left: point.x, top: point.y + (i % 2 ? 3 : -1), "--i": i, "--phase": (i * 7) % 5 } as CSSProperties}
            />
          ))}
          {front.points.map((point, i) => {
            const { glow, glass } = GLOBES[i % GLOBES.length];
            return (
              <div
                key={i}
                className="xmas-bulb absolute"
                style={
                  { left: point.x, top: point.y, "--glow": glow, "--glass": glass, "--i": i, "--phase": i % GLOBES.length } as CSSProperties
                }
              >
                <span className="xmas-halo" />
                <span className="xmas-socket" />
                <span className="xmas-globe">
                  <span className="xmas-globe-dim" />
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default StringLights;
