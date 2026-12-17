import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import { CARD_CORNERS } from "@/lib/mist-card";

interface CardRowProps {
  title: string;
  Icon: LucideIcon;
  /** Total items in this section; can be more than the cards passed in. */
  total: number;
  onSeeAll: () => void;
  children: ReactNode;
}

const ARROW_CLASS =
  "flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/[0.06] text-white transition-all duration-300 hover:bg-white hover:text-black active:scale-90 disabled:cursor-default disabled:opacity-25 disabled:hover:bg-white/[0.06] disabled:hover:text-white";

/** A titled row of cards that scrolls left and right: arrows, swipe, trackpad or keyboard. */
export const CardRow = ({ title, Icon, total, onSeeAll, children }: CardRowProps) => {
  const trackRef = useRef<HTMLUListElement>(null);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });
  const { scrollXProgress } = useScroll({ container: trackRef });
  const progress = useSpring(scrollXProgress, { stiffness: 220, damping: 36 });
  const cards = Children.toArray(children);
  const isScrollable = canScroll.left || canScroll.right;

  const updateArrows = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const left = track.scrollLeft > 4;
    const right = track.scrollLeft + track.clientWidth < track.scrollWidth - 4;
    setCanScroll((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    updateArrows();
    const observer = new ResizeObserver(updateArrows);
    observer.observe(track);
    return () => observer.disconnect();
  }, [updateArrows, cards.length]);

  const scrollByPage = (direction: 1 | -1) => {
    const track = trackRef.current;
    const card = track?.firstElementChild as HTMLElement | null;
    if (!track || !card) return;
    const step = card.offsetWidth + parseFloat(getComputedStyle(track).columnGap || "0");
    const cardsPerPage = Math.max(1, Math.floor(track.clientWidth / step));
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({ left: direction * cardsPerPage * step, behavior: reduceMotion ? "auto" : "smooth" });
  };

  return (
    <motion.section
      aria-label={title}
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6 }}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl max-[359px]:hidden bg-[#ECECEE] text-neutral-900">
            <Icon aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <h3 className="text-xl font-semibold leading-tight text-white sm:text-2xl">{title}</h3>
            <button
              type="button"
              onClick={onSeeAll}
              className="group/all mt-0.5 flex cursor-pointer items-center gap-1 whitespace-nowrap py-1 text-sm text-slate-400 transition-colors hover:text-white"
            >
              {total === 1 ? "See 1 centre" : `See all ${total} centres`}
              <ArrowRight
                aria-hidden="true"
                className="h-3.5 w-3.5 transition-transform duration-300 group-hover/all:translate-x-1"
              />
            </button>
          </div>
        </div>

        {isScrollable && (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => scrollByPage(-1)}
              disabled={!canScroll.left}
              aria-label={`Scroll ${title} left`}
              className={ARROW_CLASS}
            >
              <ChevronLeft aria-hidden="true" className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => scrollByPage(1)}
              disabled={!canScroll.right}
              aria-label={`Scroll ${title} right`}
              className={ARROW_CLASS}
            >
              <ChevronRight aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>

      {/* Bleeds to the screen edge on phones and tablets so cards slide off-screen, not into a margin */}
      <ul
        ref={trackRef}
        onScroll={updateArrows}
        className="relative -mx-4 mt-4 flex snap-x snap-mandatory scroll-px-4 items-start gap-4 overflow-x-auto overflow-y-hidden px-4 pb-9 pt-2 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:gap-5 sm:px-6 lg:mx-0 lg:scroll-px-0 lg:gap-6 lg:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {cards.map((card, i) => (
          <li key={i} className="w-[84%] max-w-[360px] shrink-0 snap-start sm:w-[46%] sm:max-w-none lg:w-[calc((100%-3rem)/3)]">
            {card}
          </li>
        ))}
        {total > cards.length && (
          <li className="w-[56%] max-w-[240px] shrink-0 snap-start sm:w-[30%] sm:max-w-none lg:w-[calc((100%-3rem)/3)]">
            <button
              type="button"
              onClick={onSeeAll}
              className={`group/more flex h-[calc(min(84vw_-_27px,360px)+132px)] w-full cursor-pointer flex-col items-center justify-center gap-3 border border-white/15 bg-white/[0.04] text-white transition-colors duration-300 hover:bg-white/[0.09] sm:h-[calc(46vw_+_114px)] lg:h-[calc((min(100vw_-_64px,1280px)-48px)/3+136px)] ${CARD_CORNERS}`}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#ECECEE] text-neutral-950 transition-transform duration-300 group-hover/more:translate-x-1.5">
                <ArrowRight aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className="text-base font-semibold">See all {total}</span>
            </button>
          </li>
        )}
      </ul>

      {isScrollable && (
        <div aria-hidden="true" className="-mt-4 h-0.5 overflow-hidden rounded-full bg-white/10">
          <motion.div className="h-full origin-left rounded-full bg-white/70" style={{ scaleX: progress }} />
        </div>
      )}
    </motion.section>
  );
};
