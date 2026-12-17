import { useEffect, useRef, type CSSProperties } from "react";
import { ICE_HEIGHT } from "./icicles";
import { addLayer } from "./snow-engine";
import { CAP_ABOVE, CAP_SIDE } from "./snow-gl";
import "./christmas.css";

interface SnowLayerProps {
  /** Layers with the same id share one drift, for cards shown more than once. */
  id: string;
  seed: number;
  /** Snow thickness; 1 suits a large card. */
  scale: number;
  /** 0 for no ice, 1 for a thick frost. */
  frost?: number;
  delay?: number;
  radiusClass?: string;
  radius?: CSSProperties["borderRadius"];
}

/** Snow lying on top, frost creeping in from the edges and icicles below. Fills a positioned parent. */
const SnowLayer = ({ id, seed, scale, frost = 1, delay = 0, radiusClass = "", radius }: SnowLayerProps) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const capRef = useRef<HTMLCanvasElement>(null);
  const frostRef = useRef<HTMLCanvasElement>(null);
  const iceRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const [root, cap] = [rootRef.current, capRef.current];
    if (!root || !cap) return;
    return addLayer({ id, seed, scale, strength: frost, delay, layer: { root, cap, frost: frostRef.current, ice: iceRef.current } });
  }, [id, seed, scale, frost, delay]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${radiusClass}`}
      style={{ borderRadius: radius }}
    >
      {frost > 0 && <canvas ref={frostRef} className="absolute inset-0 h-full w-full" />}
      <canvas
        ref={iceRef}
        className="xmas-ice absolute inset-x-0 w-full"
        style={{ top: "calc(100% - 1px)", height: ICE_HEIGHT, animationDelay: `${delay + 2.5}s` }}
      />
      <canvas
        ref={capRef}
        className="absolute max-w-none"
        style={{ left: -CAP_SIDE, width: `calc(100% + ${CAP_SIDE * 2}px)`, top: -CAP_ABOVE }}
      />
    </div>
  );
};

export default SnowLayer;
