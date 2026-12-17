import * as THREE from "three";
import { noise3 } from "./kit";
import { snowMaterial, type Ground } from "./snow-material";

const COLUMNS = 320;
const ROWS = 176;

/** Deep snow on the ground that balls leave a track in. It slowly snows over again. */
export class SnowField {
  readonly mesh: THREE.Mesh;
  readonly material;
  private heights = new Float32Array(COLUMNS * ROWS);
  private resting = new Float32Array(COLUMNS * ROWS);
  private data = new Uint16Array(COLUMNS * ROWS);
  private ground: Ground;
  private healRow = 0;
  private isChanged = true;

  constructor(private width: number, private far: number, near: number) {
    const depth = near - far;
    const map = new THREE.DataTexture(this.data, COLUMNS, ROWS, THREE.RedFormat, THREE.HalfFloatType);
    map.minFilter = map.magFilter = THREE.LinearFilter;
    this.ground = { map, width, depth, far, step: width / COLUMNS };
    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        const x = (column / (COLUMNS - 1) - 0.5) * width;
        const z = far + (row / (ROWS - 1)) * depth;
        this.resting[row * COLUMNS + column] = SnowField.shape(x, z);
      }
    }
    this.heights.set(this.resting);
    const geometry = new THREE.PlaneGeometry(width, depth, 200, 110);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, 0, far + depth / 2);
    this.material = snowMaterial(0.03, this.ground);
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** Wind-shaped drifts, higher towards the back. */
  private static shape(x: number, z: number) {
    const back = THREE.MathUtils.smoothstep(-z, 1.2, 6);
    const drift = (noise3(x * 0.34 + 4, 1, z * 0.6) - 0.5) * (0.2 + back * 0.95);
    const ripple = (noise3(x * 1.5, 5, z * 2.6 + x * 0.5) - 0.5) * 0.07;
    return drift + ripple + back * 0.35;
  }

  heightAt(x: number, z: number) {
    const column = THREE.MathUtils.clamp(Math.round((x / this.width + 0.5) * (COLUMNS - 1)), 0, COLUMNS - 1);
    const row = THREE.MathUtils.clamp(Math.round(((z - this.far) / this.ground.depth) * (ROWS - 1)), 0, ROWS - 1);
    return this.resting[row * COLUMNS + column];
  }

  /** Presses a round track into the snow and heaps some of it up at the sides. */
  press(x: number, z: number, radius: number, depth: number) {
    const stepX = this.width / (COLUMNS - 1);
    const stepZ = this.ground.depth / (ROWS - 1);
    const reach = radius * 1.9;
    const [c, r] = [(x + this.width / 2) / stepX, (z - this.far) / stepZ];
    for (let row = Math.max(0, Math.floor(r - reach / stepZ)); row <= Math.min(ROWS - 1, r + reach / stepZ); row++) {
      for (let column = Math.max(0, Math.floor(c - reach / stepX)); column <= Math.min(COLUMNS - 1, c + reach / stepX); column++) {
        const away = Math.hypot((column - c) * stepX, (row - r) * stepZ) / radius;
        const n = row * COLUMNS + column;
        const crumbly = 0.75 + noise3(column * 0.45, 2, row * 0.45) * 0.5;
        if (away < 1) {
          const bowl = this.resting[n] - depth * (1 - away * away) * crumbly;
          if (bowl < this.heights[n]) this.heights[n] += (bowl - this.heights[n]) * 0.5;
        } else if (away < 1.9 && this.heights[n] >= this.resting[n] - 0.004) {
          const bank = this.resting[n] + depth * 0.42 * Math.sin(((away - 1) / 0.9) * Math.PI) ** 2 * crumbly;
          if (bank > this.heights[n]) this.heights[n] += (bank - this.heights[n]) * 0.16;
        }
      }
    }
    this.isChanged = true;
  }

  update(dt: number) {
    // Heal a few rows at a time; a track takes about a minute to disappear
    const rows = 22;
    const heal = Math.min(1, dt * (ROWS / rows) * 0.035);
    for (let k = 0; k < rows; k++) {
      const row = (this.healRow = (this.healRow + 1) % ROWS);
      for (let column = 0; column < COLUMNS; column++) {
        const n = row * COLUMNS + column;
        const gap = this.resting[n] - this.heights[n];
        if (gap > 0.0005 || gap < -0.0005) {
          this.heights[n] += gap * heal;
          this.isChanged = true;
        }
      }
    }
    if (!this.isChanged) return;
    this.isChanged = false;
    for (let i = 0; i < this.data.length; i++) this.data[i] = THREE.DataUtils.toHalfFloat(this.heights[i]);
    this.ground.map.needsUpdate = true;
  }
}
