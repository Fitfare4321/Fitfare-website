import { useEffect, useRef, useState } from "react";
import { GuideHand, SnowmanGuide } from "./SnowmanGuide";
import { deliveries } from "./three/deliveries";
import type { SnowmanScene, Step } from "./three/snowman-scene";

/** Room for the guide above the snow. */
const GUIDE_HEIGHT = 68;
/** How long the footer has to be in view before the demonstration starts. */
const DEMO_AFTER_MS = 900;

/**
 * Snow along the bottom of the footer that visitors can build a snowman from. The first time it comes into view, a
 * hand builds one by itself, so everyone can see what it's for; they can take over at any moment. Santa's presents
 * and sweets land here too.
 */
const SnowmanGarden = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  const [step, setStep] = useState<Step>("roll");
  const [isReady, setIsReady] = useState(false);
  const [guideTop, setGuideTop] = useState(0);
  const [swipeTop, setSwipeTop] = useState(0);
  const [isDemo, setIsDemo] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);
  const handRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const footer = canvas?.closest("footer");
    const wrapper = document.getElementById("footer");
    if (!canvas || !footer || !wrapper) return;
    let scene: SnowmanScene | null = null;
    let isGone = false;
    let isLoading = false;
    let isVisible = false;
    let frame = 0;
    let previous = 0;
    let pointer: number | null = null;
    let demoTimer: ReturnType<typeof setTimeout> | undefined;
    let isDemoOver = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let isMostlyVisible = false;
    const planDemo = () => {
      clearTimeout(demoTimer);
      if (isDemoOver || !isMostlyVisible || !scene) return;
      demoTimer = setTimeout(() => {
        isDemoOver = true;
        setIsDemo(true);
        scene?.startDemo();
      }, DEMO_AFTER_MS);
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.04, Math.max(0, (now - previous) / 1000));
      previous = now;
      scene?.update(dt);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (!scene || !isVisible) return;
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const resize = () => {
      const [width, height] = [footer.clientWidth, footer.clientHeight];
      // Layout positions, because the content is still sliding into place while the footer scrolls in
      const bottomOf = (element: HTMLElement | null) => {
        let y = element?.offsetHeight ?? 0;
        for (let at = element; at && at !== footer; at = at.offsetParent as HTMLElement | null) y += at.offsetTop;
        return y;
      };
      const buttons = bottomOf(footer.querySelector(":scope > .z-10 > div"));
      const links = footer.querySelector<HTMLElement>(":scope > .z-20");
      const horizon = Math.min(0.74, Math.max(0.5, (buttons + GUIDE_HEIGHT + (width < 768 ? 22 : 34)) / height));
      const floor = links ? links.offsetTop + 8 : height * 0.85;
      setSwipeTop((horizon * height + floor) / 2 - (width < 768 ? 4 : 8));
      setGuideTop(horizon * height - GUIDE_HEIGHT);
      deliveries.snowLine = horizon * height - 40;
      scene?.resize(width, height, horizon, floor / height);
    };
    const load = async () => {
      if (isLoading) return;
      isLoading = true;
      const { SnowmanScene } = await import("./three/snowman-scene");
      if (isGone) return;
      try {
        scene = await SnowmanScene.create(canvas);
      } catch {
        return; // no WebGL: the footer simply has no snow
      }
      if (isGone) {
        scene.dispose();
        return;
      }
      footer.classList.add("xmas-snowy");
      scene.onStep = setStep;
      scene.onHand = (at) => {
        const hand = handRef.current;
        if (!at) setIsDemo(false);
        if (!hand) return;
        hand.style.visibility = at ? "visible" : "hidden";
        if (!at) return;
        hand.style.transform = `translate(${at.x - 14}px, ${at.y - 4}px)`;
        hand.classList.toggle("is-down", at.isDown);
      };
      resize();
      await scene.prepare();
      if (isGone) return;
      setIsReady(true);
      run();
      planDemo();
    };

    // Load a little before it's needed; only draw while the footer is on screen
    const nearby = new IntersectionObserver(([entry]) => entry.isIntersecting && load(), { rootMargin: "1200px" });
    const onScreen = new IntersectionObserver(
      ([entry]) => {
        const wasVisible = isVisible;
        isVisible = entry.isIntersecting;
        isMostlyVisible = entry.intersectionRatio > 0.75;
        if (isVisible !== wasVisible) run();
        planDemo();
      },
      { threshold: [0, 0.75, 0.8] }
    );
    nearby.observe(wrapper);
    onScreen.observe(wrapper);
    const sizes = new ResizeObserver(resize);
    sizes.observe(footer);

    const place = (event: { clientX: number; clientY: number }) => {
      const box = canvas.getBoundingClientRect();
      return [event.clientX - box.left, event.clientY - box.top] as const;
    };
    const isLink = (target: EventTarget | null) => target instanceof Element && target.closest("a, button") !== null;
    const onDown = (event: PointerEvent) => {
      if (!scene || pointer !== null || event.button !== 0 || isLink(event.target) || !scene.canGrab(...place(event))) return;
      scene.stopDemo();
      clearTimeout(demoTimer);
      isDemoOver = true;
      if (!scene.grab(...place(event))) return;
      setHasPlayed(true);
      pointer = event.pointerId;
      document.documentElement.classList.add("xmas-rolling");
      event.preventDefault();
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId === pointer) scene?.drag(...place(event));
      else if (event.pointerType === "mouse" && scene) {
        footer.style.cursor = !isLink(event.target) && scene.canGrab(...place(event)) ? "grab" : "";
      }
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      document.documentElement.classList.remove("xmas-rolling");
      scene?.drop();
    };
    // A finger on the snow rolls a ball instead of scrolling. Anywhere else the page scrolls as usual
    const onTouch = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (scene && event.touches.length === 1 && !isLink(event.target) && scene.canGrab(...place(touch))) event.preventDefault();
    };
    footer.addEventListener("pointerdown", onDown);
    footer.addEventListener("touchstart", onTouch, { passive: false });
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);

    return () => {
      isGone = true;
      cancelAnimationFrame(frame);
      clearTimeout(demoTimer);
      deliveries.snowLine = 0;
      nearby.disconnect();
      onScreen.disconnect();
      sizes.disconnect();
      footer.removeEventListener("pointerdown", onDown);
      footer.removeEventListener("touchstart", onTouch);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.documentElement.classList.remove("xmas-rolling");
      footer.style.cursor = "";
      footer.classList.remove("xmas-snowy");
      scene?.dispose();
    };
  }, []);

  const isYourTurn = step === "done" && !isDemo && !hasPlayed;
  // The guide has done its job by then, and would only be in the way
  const [isGuideOver, setIsGuideOver] = useState(false);
  useEffect(() => {
    setIsGuideOver(false);
    if (step !== "done" || !hasPlayed) return;
    const timer = setTimeout(() => setIsGuideOver(true), 6000);
    return () => clearTimeout(timer);
  }, [step, hasPlayed]);
  const showSwipe = !hasPlayed && !isDemo && (isYourTurn || step === "roll");
  return (
    <>
      <canvas
        ref={ref}
        aria-hidden="true"
        className={`xmas-garden pointer-events-none absolute inset-0 z-[5] h-full w-full transition-opacity duration-1000 ${isReady ? "opacity-100" : "opacity-0"}`}
      />
      {isReady && (
        <>
          {/* Keeps the phone menu readable over the snow */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[6] h-36 bg-gradient-to-t from-[#04070f] via-[#04070f]/80 to-transparent md:hidden" />
          <div className={`xmas-guide pointer-events-none absolute inset-x-0 z-[12] transition-opacity duration-700 ${isGuideOver ? "opacity-0" : "opacity-100"}`} style={{ top: guideTop }}>
            <SnowmanGuide step={step} isDemo={isDemo} isYourTurn={isYourTurn} />
          </div>
          <GuideHand ref={handRef} className="invisible" />
          {/* Once the demonstration is over, the hand keeps inviting until someone plays */}
          {showSwipe && (
            <div className="pointer-events-none absolute left-[68%] z-[13]" style={{ top: swipeTop }}>
              <GuideHand className="xmas-swipe is-down" />
            </div>
          )}
        </>
      )}
    </>
  );
};

export default SnowmanGarden;
