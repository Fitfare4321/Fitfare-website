import type * as THREE from "three";

/**
 * Hands treats from Santa's flight over to the snow in the footer, which is a separate picture.
 * Everything is in screen pixels.
 */
export interface Delivery {
  kind: number;
  x: number;
  y: number;
  /** Pixels for one unit of the treat's own size. */
  scale: number;
  /** Pixels per second. */
  speed: { x: number; y: number };
  turn: THREE.Quaternion;
  time: number;
}

const MOST = 40;

export const deliveries = {
  waiting: [] as Delivery[],
  /** Where the footer's snow begins on the screen. Until it's there, the treats only go as far as the footer. */
  snowLine: 0,
  add(delivery: Omit<Delivery, "time">) {
    this.waiting.push({ ...delivery, time: performance.now() });
    if (this.waiting.length > MOST) this.waiting.shift();
  },
};
