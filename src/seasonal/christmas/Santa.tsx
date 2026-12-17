import { useEffect, useRef } from "react";
import { SantaSound } from "./santa-sound";

/** Between the far-off "ho ho ho" and Santa appearing. */
const HEARD_FIRST_MS = 1900;
/** Initial delay after reload so Santa appears within the first  8 seconds. */
const FIRST_COME_MS = 8000;
/** Loop interval between Santa's flights. */
const AGAIN_AFTER_MS = 30000;
/** Seconds into the flight after which he's too far gone to start speaking. */
const TOO_LATE_TO_SPEAK = 11;

/**
 * Santa flies past on a continuous loop. On load he appears within the first 5 seconds, then returns every
 * 30 seconds, waving, wishing you a merry Christmas and showering the page with presents and sweets down to the footer.
 *
 * Browsers allow no sound before the first click, tap or key press. If that comes while he's in view he speaks up
 * right then, and after it his laugh and greeting play automatically on every pass.
 */
const Santa = () => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let isGone = false;
    let isBusy = false;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout>;
    let flight: import("./three/santa-flight").SantaFlight | null = null;
    let speakAt = 0;
    let direction = 1;
    /** How long he has been flying; negative when he isn't. */
    let seconds = -1;
    let hasLaughed = false;
    const sound = new SantaSound();

    const getReady = async () => {
      sound.download();
      const { SantaFlight, SPEAK_AT } = await import("./three/santa-flight");
      if (isGone) return;
      speakAt = SPEAK_AT;
      flight = new SantaFlight(canvas);
      await flight.prepare();
    };
    let ready: Promise<void> | null = null;

    const fly = () => {
      if (isGone || !flight) return;
      canvas.style.display = "block";
      flight.start(direction);
      seconds = 0;
      let hasSpoken = false;
      let previous = performance.now();
      const tick = (now: number) => {
        const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
        previous = now;
        seconds += dt;
        // Keeps trying, in case sound is only allowed once he's already here
        if (!hasSpoken && seconds > speakAt && seconds < TOO_LATE_TO_SPEAK && sound.isAllowed) {
          hasSpoken = sound.play("here", direction * -0.4) > 0;
          if (hasSpoken) flight?.speak();
        }
        if (flight?.update(dt)) {
          frame = requestAnimationFrame(tick);
          return;
        }
        canvas.style.display = "none";
        isBusy = false;
        seconds = -1;
        hasLaughed = false;
        direction *= -1;
        timer = setTimeout(come, AGAIN_AFTER_MS);
      };
      frame = requestAnimationFrame(tick);
    };

    const come = async () => {
      if (isBusy || isGone) return;
      clearTimeout(timer);
      if (document.hidden) {
        timer = setTimeout(come, 3000);
        return;
      }
      isBusy = true;
      try {
        await (ready ??= getReady());
      } catch {
        isBusy = false;
        return; // no WebGL
      }
      if (isGone) return;
      if (sound.isAllowed) {
        await sound.prepare().catch(() => undefined);
        if (isGone) return;
        hasLaughed = sound.play("coming", direction) > 0;
        timer = setTimeout(fly, HEARD_FIRST_MS);
      } else {
        fly();
      }
    };

    // Built quietly right after mount so he is ready within the first 5 seconds
    const early = setTimeout(() => (ready ??= getReady()).catch(() => undefined), 500);
    sound.onAllowed = async () => {
      await sound.prepare().catch(() => undefined);
      // Still on his way: there's time for the far-off laugh before he speaks
      if (!isGone && !hasLaughed && seconds >= 0 && seconds < speakAt - 2.6) hasLaughed = sound.play("coming", direction) > 0;
    };
    timer = setTimeout(come, FIRST_COME_MS);
    const onResize = () => flight?.resize();
    window.addEventListener("resize", onResize);

    return () => {
      isGone = true;
      clearTimeout(timer);
      clearTimeout(early);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      sound.dispose();
      flight?.dispose();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="xmas-santa pointer-events-none fixed inset-0 z-[41] hidden h-full w-full"
    />
  );
};

export default Santa;
