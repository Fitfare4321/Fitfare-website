import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { setTilt } from "./snow-engine";
import SnowLayer from "./SnowLayer";

/**
 * Puts snow on cards in the sections below the hero without touching those sections' code:
 * a layer is added next to each card (cards clip their own contents) and copies its position,
 * size, transform and opacity, so it stays attached while the card animates.
 */
interface Target {
  selector: string;
  /** Snow thickness; 1 suits a large card. */
  scale?: number;
  /** 0 for no ice, 1 for a thick frost. Lighter on cards with text. */
  frost?: number;
  /** The element doesn't clip its contents, so the layer can simply go inside it. */
  inside?: boolean;
  /** The cards sit in a sideways-scrolling strip. */
  scroller?: boolean;
  /** The cards are stacked in 3D; keeps the snow in front of its card when they tilt. */
  in3d?: boolean;
  /** Degrees the card is leaning over; snow slides off past a point. */
  tilt?: (card: HTMLElement) => number;
}

const leaning = (transform: string, pattern: RegExp) => {
  const degrees = Math.abs(Number(pattern.exec(transform)?.[1] ?? 0)) % 360;
  return Math.min(degrees, 360 - degrees);
};

const TARGETS: Target[] = [
  {
    selector: '[id^="works-wheel-"] > span', // Activities wheel
    tilt: (card) => leaning(card.parentElement?.style.transform ?? "", /rotateZ\((-?[\d.]+)deg/),
  },
  { selector: "#activities .snap-x > div.snap-center", scroller: true }, // Activities on phones
  { selector: ".why-gallery-container .group.cursor-pointer", frost: 0.8 }, // Why FitFare
  { selector: '#available-cities .border-white[class*="shadow-[0_25px_60px"]', in3d: true }, // Front city card
  { selector: "#phone-carousel-track .rounded-\\[3rem\\].absolute", inside: true, frost: 0 }, // App screens
  { selector: '[class*="perspective-[1200px]"] > .group' }, // Roadmap
  { selector: ".bento-card", frost: 0.75 }, // Partners
  { selector: "#faq button > div:first-child", inside: true, frost: 0, scale: 0.46 }, // Questions
  { selector: "#footer .footer-glass-pill.px-10", frost: 0, scale: 0.5 }, // Download buttons
];

interface Ledge {
  key: number;
  target: Target;
  card: HTMLElement;
  host: HTMLElement;
  radius: number;
  isOn: boolean;
}

let nextKey = 1;

function readRadius(card: HTMLElement) {
  const radius = parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0;
  return Math.max(6, Math.min(radius, card.offsetHeight / 2, card.offsetWidth / 2));
}

const SectionSnow = () => {
  const [ledges, setLedges] = useState<Ledge[]>([]);

  useEffect(() => {
    const known = new Map<HTMLElement, Ledge>();
    const visible = new Set<Ledge>();
    const byHost = new WeakMap<Element, Ledge>();
    const publish = () => setLedges([...known.values()]);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const ledge = byHost.get(entry.target);
          if (!ledge) continue;
          if (entry.isIntersecting) visible.add(ledge);
          else visible.delete(ledge);
          // Snow settles the first time a good part of the card is on screen
          if (entry.intersectionRatio > 0.3 && !ledge.isOn) {
            ledge.isOn = true;
            publish();
          }
        }
      },
      { threshold: [0, 0.31] }
    );

    const follow = (ledge: Ledge) => {
      const { card, host, target } = ledge;
      if (!target.inside) {
        const copy: Record<string, string> = {
          left: `${card.offsetLeft}px`,
          top: `${card.offsetTop}px`,
          width: `${card.offsetWidth}px`,
          height: `${card.offsetHeight}px`,
          transform: target.in3d ? `translateZ(1px) ${card.style.transform.replace("none", "")}`.trim() : card.style.transform,
          opacity: card.style.opacity,
        };
        for (const name in copy) {
          if (host.style.getPropertyValue(name) !== copy[name]) host.style.setProperty(name, copy[name]);
        }
      }
      if (target.tilt) setTilt(`ledge-${ledge.key}`, target.tilt(card));
    };

    const remove = (ledge: Ledge) => {
      observer.unobserve(ledge.host);
      visible.delete(ledge);
      known.delete(ledge.card);
    };

    const scan = () => {
      let changed = false;
      for (const ledge of [...known.values()]) {
        if (!ledge.card.isConnected) {
          remove(ledge);
          // After React lets go of the portal
          setTimeout(() => ledge.host.remove(), 50);
          changed = true;
        }
      }
      for (const target of TARGETS) {
        document.querySelectorAll<HTMLElement>(target.selector).forEach((card) => {
          if (known.has(card) || card.offsetWidth === 0) return;
          const host = document.createElement("div");
          host.className = `xmas-ledge ${target.inside ? "inset-0" : ""}`;
          if (target.scroller) card.parentElement?.classList.add("xmas-scroller");
          (target.inside ? card : card.parentElement)?.appendChild(host);
          const ledge = { key: nextKey++, target, card, host, radius: readRadius(card), isOn: false };
          known.set(card, ledge);
          byHost.set(host, ledge);
          follow(ledge);
          observer.observe(host);
          changed = true;
        });
      }
      if (changed) publish();
    };

    scan();
    // Some cards come and go: the front city card, and phone or desktop layouts
    const timer = setInterval(scan, 700);
    let frame = requestAnimationFrame(function tick() {
      visible.forEach(follow);
      frame = requestAnimationFrame(tick);
    });

    return () => {
      clearInterval(timer);
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.querySelectorAll(".xmas-scroller").forEach((el) => el.classList.remove("xmas-scroller"));
      const hosts = [...known.values()].map((ledge) => ledge.host);
      setTimeout(() => hosts.forEach((host) => host.remove()), 0);
    };
  }, []);

  return ledges
    .filter((ledge) => ledge.isOn)
    .map(({ key, target, host, radius }) =>
      createPortal(
        <SnowLayer
          id={`ledge-${key}`}
          seed={key * 13 + 5}
          scale={target.scale ?? 1}
          frost={target.frost}
          delay={0.5}
          radius={radius}
        />,
        host,
        String(key)
      )
    );
};

export default SectionSnow;
