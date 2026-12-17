/**
 * Turns a photo into the soft, coloured "mist" it melts into on a centre card, plus matching
 * button colours. Done on a tiny canvas rather than with CSS `filter: blur()`, because
 * index.css removes filters on phones and large live blurs are slow to scroll.
 */

export interface PhotoMist {
  /** Small PNG data URL; the browser smooths it when it is stretched over the card. */
  url: string;
  /** Solid colour the mist ends in. Dark enough for white text. */
  base: string;
  buttonFrom: string;
  buttonTo: string;
  buttonText: string;
}

// The mist is 1 : 1.5 and the photo 1 : 1.1, both starting at the top of the card
const WIDTH = 30;
const HEIGHT = 45;
const PHOTO_HEIGHT = 33;

/** Rows between which the mist darkens for the text, then settles into the solid base colour. */
const TEXT_ROWS = [15, 27] as const;
const BASE_ROWS = [34, 44] as const;

/** Linear luminance limit behind white text (about 5.5:1 contrast). */
const MAX_TEXT_LUMINANCE = 0.14;

export const NEUTRAL_MIST: PhotoMist = {
  url: "",
  base: "hsl(220 8% 24%)",
  buttonFrom: "hsl(220 20% 98%)",
  buttonTo: "hsl(220 14% 87%)",
  buttonText: "hsl(220 14% 18%)",
};

// The same photo appears in several rows
const cache = new Map<string, PhotoMist>();

const smoothstep = ([from, to]: readonly [number, number], value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const toLinear = (channel: number) => Math.pow(channel / 255, 2.2);
const toSrgb = (linear: number) => 255 * Math.pow(linear, 1 / 2.2);
const luminance = (r: number, g: number, b: number) =>
  0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

/** Hue and saturation of the photo, with vivid pixels counting for more than grey ones. */
function dominantColour(data: Uint8ClampedArray) {
  let r = 0, g = 0, b = 0, total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const max = Math.max(data[i], data[i + 1], data[i + 2]);
    const min = Math.min(data[i], data[i + 1], data[i + 2]);
    const weight = 4 + (max - min);
    r += data[i] * weight;
    g += data[i + 1] * weight;
    b += data[i + 2] * weight;
    total += weight;
  }
  r /= total * 255;
  g /= total * 255;
  b /= total * 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 0.004) return { hue: 220, saturation: 0.08 };
  const sector = max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  const saturation = delta / (1 - Math.abs(max + min - 1));
  return { hue: sector * 60, saturation: Math.min(0.55, Math.max(0.1, saturation * 1.9)) };
}

function hslToRgb(h: number, s: number, l: number) {
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)];
}

/** Scales a colour to a given luminance while keeping its hue. */
function withLuminance([r, g, b]: number[], target: number) {
  const scale = target / Math.max(0.001, luminance(r, g, b));
  return [r, g, b].map((c) => Math.min(255, toSrgb(toLinear(c) * scale)));
}

function boxBlur(data: Uint8ClampedArray, radius: number, horizontal: boolean) {
  const source = data.slice();
  const clamp = (value: number, max: number) => Math.min(max - 1, Math.max(0, value));
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let d = -radius; d <= radius; d++) {
          const sx = horizontal ? clamp(x + d, WIDTH) : x;
          const sy = horizontal ? y : clamp(y + d, HEIGHT);
          sum += source[(sy * WIDTH + sx) * 4 + c];
        }
        data[(y * WIDTH + x) * 4 + c] = sum / (radius * 2 + 1);
      }
    }
  }
}

/** `img` must be loaded with crossOrigin="anonymous". Falls back to neutral grey on failure. */
export function createPhotoMist(img: HTMLImageElement): PhotoMist {
  const cached = cache.get(img.src);
  if (cached) return cached;

  try {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return NEUTRAL_MIST;

    // Same crop as object-cover, so the mist lines up with the photo above it
    const { naturalWidth: w, naturalHeight: h } = img;
    const scale = Math.max(WIDTH / w, PHOTO_HEIGHT / h);
    const cropW = WIDTH / scale;
    const cropH = PHOTO_HEIGHT / scale;
    const crop = [(w - cropW) / 2, (h - cropH) / 2, cropW, cropH] as const;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, ...crop, 0, 0, WIDTH, PHOTO_HEIGHT);
    // Mirror it below, so colours carry on past the photo's bottom edge
    ctx.setTransform(1, 0, 0, -1, 0, PHOTO_HEIGHT * 2);
    ctx.drawImage(img, ...crop, 0, 0, WIDTH, PHOTO_HEIGHT);

    const image = ctx.getImageData(0, 0, WIDTH, HEIGHT);
    const { data } = image;
    const { hue, saturation } = dominantColour(data);
    const base = withLuminance(hslToRgb(hue, saturation, 0.4), 0.1);

    for (let pass = 0; pass < 3; pass++) {
      boxBlur(data, 2, true);
      boxBlur(data, 2, false);
    }

    for (let y = 0; y < HEIGHT; y++) {
      const text = smoothstep(TEXT_ROWS, y);
      const solid = smoothstep(BASE_ROWS, y);
      for (let x = 0; x < WIDTH; x++) {
        const i = (y * WIDTH + x) * 4;
        const grey = (data[i] + data[i + 1] + data[i + 2]) / 3;
        // Richer colour than the photo, with a touch of its main hue
        let rgb = [0, 1, 2].map((c) => {
          const vivid = Math.min(255, Math.max(0, grey + (data[i + c] - grey) * (1 + 0.7 * text)));
          return vivid + (base[c] - vivid) * 0.3 * text;
        });
        const lum = luminance(rgb[0], rgb[1], rgb[2]);
        if (lum > MAX_TEXT_LUMINANCE) rgb = withLuminance(rgb, lum + (MAX_TEXT_LUMINANCE - lum) * text);
        for (let c = 0; c < 3; c++) data[i + c] = rgb[c] + (base[c] - rgb[c]) * solid;
      }
    }
    // Darkening bright areas can leave hard edges, so soften once more
    boxBlur(data, 1, true);
    boxBlur(data, 1, false);
    ctx.putImageData(image, 0, 0);

    const hsl = (s: number, l: number) => `hsl(${Math.round(hue)} ${Math.round(s * 100)}% ${l}%)`;
    const mist: PhotoMist = {
      url: canvas.toDataURL(),
      base: `rgb(${base.map(Math.round).join(" ")})`,
      buttonFrom: hsl(saturation, 97),
      buttonTo: hsl(saturation * 0.9, 86),
      buttonText: hsl(Math.min(0.7, saturation * 1.3), 20),
    };
    cache.set(img.src, mist);
    return mist;
  } catch {
    return NEUTRAL_MIST;
  }
}
