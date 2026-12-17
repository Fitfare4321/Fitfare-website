import type { CSSProperties } from "react";
import type { PhotoMist } from "@/lib/photo-mist";

/** Rounded corners, with the softer "squircle" curve in browsers that support it. */
export const CARD_CORNERS =
  "rounded-[44px] supports-[corner-shape:squircle]:rounded-[76px] supports-[corner-shape:squircle]:[corner-shape:squircle]";

/** Card background and button colours taken from the photo. */
export const mistStyle = (mist: PhotoMist) =>
  ({
    backgroundColor: mist.base,
    "--button-from": mist.buttonFrom,
    "--button-to": mist.buttonTo,
    "--button-text": mist.buttonText,
  }) as CSSProperties;
