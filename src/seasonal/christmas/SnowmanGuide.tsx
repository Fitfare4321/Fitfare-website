import { forwardRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Step } from "./three/snowman-scene";

const CAPTIONS: Record<Step, string> = {
  roll: "Drag the snow to build a snowman",
  grow: "Keep rolling to make it bigger",
  second: "Roll a smaller ball for the head",
  stack: "Drop it on top of the big one",
  done: "You made a snowman!",
};
const STAGE: Record<Step, number> = { roll: 0, grow: 0, second: 1, stack: 1, done: 2 };

const PICTURES = [
  <circle key="ball" cx="14" cy="15" r="7" />,
  <g key="two">
    <circle cx="14" cy="20" r="7" />
    <circle cx="14" cy="9.5" r="4.4" />
  </g>,
  <g key="man">
    <circle cx="14" cy="20" r="7" />
    <circle cx="14" cy="9.5" r="4.4" />
    <path d="M9.4 5.6h9.2M11.2 5.4V1.4h5.6v4M7.2 18 2.8 14.6M20.8 18l4.4-3.4" />
    <path d="M14 18.4v.01M14 21.6v.01M12.6 9.2v.01M15.4 9.2v.01" strokeWidth="2" />
  </g>,
];

/** One line of text and three small drawings: what to do in the snow, and how far along it is. */
export const SnowmanGuide = ({ step, isDemo, isYourTurn }: { step: Step; isDemo: boolean; isYourTurn: boolean }) => {
  const caption = isDemo ? "Build a snowman" : isYourTurn ? "Your turn: drag the snow" : CAPTIONS[step];
  const stage = isYourTurn ? -1 : STAGE[step];
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative h-6 w-full">
        <AnimatePresence initial={false}>
          <motion.p
            key={caption}
            aria-live="polite"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-x-0 whitespace-nowrap text-center text-base font-semibold leading-6 text-white"
          >
            {caption}
          </motion.p>
        </AnimatePresence>
      </div>
      <div aria-hidden="true" className="flex items-center gap-2.5">
        {PICTURES.map((picture, index) => (
          <div key={index} className="flex items-center gap-2.5">
            {index > 0 && (
              <span className="relative h-[1.5px] w-7 overflow-hidden rounded-full bg-white/25">
                <span className={`absolute inset-0 origin-left rounded-full bg-white transition-transform duration-700 ease-out ${stage >= index ? "scale-x-100" : "scale-x-0"}`} />
              </span>
            )}
            <svg
              viewBox="0 0 28 28"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`h-7 w-7 transition-all duration-500 ${index === stage ? "scale-110 text-white" : index < stage ? "text-white/85" : "text-white/45"}`}
            >
              {picture}
            </svg>
          </div>
        ))}
      </div>
    </div>
  );
};

/** A hand that shows the gesture. The scene moves it; `isDown` presses it onto the snow. */
export const GuideHand = forwardRef<HTMLDivElement, { className?: string }>(({ className = "" }, ref) => (
  <div ref={ref} aria-hidden="true" className={`xmas-hand pointer-events-none absolute left-0 top-0 z-[13] ${className}`}>
    <span className="xmas-press" />
    <svg viewBox="0 0 32 32" className="h-9 w-9">
      <path
        d="M12.4 4.2c1.3 0 2.3 1 2.3 2.3v7.3l.5-.1c1-.2 1.9.2 2.4 1 .4-.3 1-.5 1.6-.4.9.1 1.6.6 1.9 1.3.4-.2.8-.3 1.3-.2 1.2.2 2 1.2 2 2.4v4.3c0 4-2.9 6.9-6.9 6.9h-1.3c-2.4 0-4.3-.9-5.8-2.8l-4.9-6.4c-.8-1-.6-2.4.4-3.1.9-.7 2.1-.6 2.9.1l1.3 1.2V6.5c0-1.3 1-2.3 2.3-2.3Z"
        fill="#fff"
        stroke="#1b2942"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M17.6 18.6v-3.2M21.1 18.8v-2.6M14.7 18.4v-4.6" stroke="#1b2942" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  </div>
));
GuideHand.displayName = "GuideHand";
