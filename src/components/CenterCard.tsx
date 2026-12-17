import { useId, useState, type CSSProperties } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ChevronUp, Dumbbell, MapPin } from "lucide-react";
import type { DelhiCenter } from "@/lib/delhi-centers";
import { MistPhoto } from "@/components/MistPhoto";
import { CARD_CORNERS, mistStyle } from "@/lib/mist-card";
import { NEUTRAL_MIST } from "@/lib/photo-mist";

/** Photos offered per centre (the API returns up to 10). */
const MAX_PHOTOS = 5;

const APP_STORE_URL = "https://apps.apple.com/in/app/fitfare-pay-per-go-fitness/id6797875405";
const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=in.fitfare.app";

const getAppUrl = () =>
  /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) ? APP_STORE_URL : PLAY_STORE_URL;

const EASE = [0.16, 1, 0.3, 1] as const;
/** Close to critically damped, so panels settle without a visible bounce in height. */
const DROP = { type: "spring", stiffness: 240, damping: 30 } as const;

const listVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.045, delayChildren: 0.08 } },
};
const itemVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
};

const PILL_STYLE: CSSProperties = {
  backgroundImage: "linear-gradient(to bottom, var(--button-from), var(--button-to))",
  color: "var(--button-text)",
};
const PILL_CLASS =
  "relative h-[52px] min-w-0 cursor-pointer overflow-hidden whitespace-nowrap rounded-full text-[15px] font-semibold shadow-[0_10px_24px_-8px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.9)] outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black/60";

interface CenterCardProps {
  center: DelhiCenter;
  index: number;
}

/**
 * Closed: the photo melts into a mist of its own colours, with the centre's name and one button.
 * Open: the mist drops down to show the location and amenities.
 * Each card opens on its own, so opening one never moves another out from under the pointer.
 */
export const CenterCard = ({ center, index }: CenterCardProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId(); // the same centre can appear in several rows
  const photos = center.images.slice(0, MAX_PHOTOS);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [mist, setMist] = useState(NEUTRAL_MIST);
  const toggle = () => setIsOpen((open) => !open);

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 44, scale: 0.95 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, margin: "-40px 0px" }}
        transition={{ duration: 0.8, delay: (index % 3) * 0.09, ease: EASE }}
        className="w-full min-w-0"
      >
        <article
          style={mistStyle(mist)}
          className={`group relative isolate overflow-hidden transition-[background-color] duration-700 ${CARD_CORNERS}`}
        >
          <MistPhoto
            photo={photos[photoIndex]}
            mist={mist}
            onMist={setMist}
            zoomClass={isOpen ? "scale-105" : "group-hover:scale-[1.06]"}
            fallback={<Dumbbell className="h-16 w-16 text-white/40" strokeWidth={1.3} />}
          />

          {/* Bigger click target for pointers; keyboards and screen readers use the button below */}
          <div onClick={toggle} className="cursor-pointer">
            <div className="aspect-square" />
            <h3 className="-mt-7 flex min-h-[60px] items-center justify-center px-6 text-center">
              <span
                className={`text-balance break-words text-[22px] font-semibold leading-[1.25] tracking-tight text-white sm:text-2xl sm:leading-[1.25] ${
                  isOpen ? "" : "line-clamp-2"
                }`}
              >
                {center.name}
              </span>
            </h3>
          </div>

          {/* ── DETAILS: the mist opens up under the name ── */}
          <AnimatePresence initial={false}>
            {isOpen && (
              <motion.div
                id={panelId}
                key="details"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={DROP}
                className="overflow-hidden"
              >
                <motion.div
                  variants={listVariants}
                  initial="hidden"
                  animate="visible"
                  className="px-5 pt-1 text-center sm:px-6"
                >
                  <motion.a
                    variants={itemVariants}
                    href={center.mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mx-auto block w-fit max-w-full text-balance rounded-lg px-2 py-1.5 text-sm leading-snug text-white/90 underline-offset-4 transition-colors hover:text-white hover:underline"
                  >
                    <MapPin aria-hidden="true" className="mr-1.5 inline h-4 w-4 align-[-3px]" />
                    {[center.area, center.city].filter(Boolean).join(", ")}
                    <span className="sr-only">(opens Google Maps)</span>
                  </motion.a>

                  {photos.length > 1 && (
                    <motion.div variants={itemVariants} className="flex justify-center">
                      {photos.map((url, i) => (
                        <button
                          key={url}
                          type="button"
                          onClick={() => setPhotoIndex(i)}
                          aria-label={`Show photo ${i + 1} of ${photos.length}`}
                          aria-current={i === photoIndex}
                          className="group/dot flex h-8 min-w-6 cursor-pointer items-center justify-center px-1"
                        >
                          <span
                            className={`h-1.5 rounded-full transition-all duration-500 ${
                              i === photoIndex ? "w-6 bg-white" : "w-1.5 bg-white/50 group-hover/dot:bg-white/80"
                            }`}
                          />
                        </button>
                      ))}
                    </motion.div>
                  )}

                  {center.amenities.length > 0 && (
                    <motion.ul
                      variants={listVariants}
                      aria-label="Amenities"
                      className="mt-3 flex flex-wrap justify-center gap-2"
                    >
                      {center.amenities.map(({ label, Icon }) => (
                        <motion.li
                          key={label}
                          variants={itemVariants}
                          className="flex min-w-0 items-center gap-1.5 rounded-full bg-black/20 py-2 pl-2.5 pr-3.5 text-[13px] font-medium leading-tight text-white"
                        >
                          <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-white/80" strokeWidth={1.8} />
                          <span className="min-w-0">{label}</span>
                        </motion.li>
                      ))}
                    </motion.ul>
                  )}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── BUTTONS: "View details" shrinks to a round close button as "Book" grows beside it ── */}
          <div className="flex px-6 pb-7 pt-5 sm:px-7 sm:pb-8">
            <motion.button
              type="button"
              onClick={toggle}
              aria-expanded={isOpen}
              aria-controls={isOpen ? panelId : undefined}
              aria-label={isOpen ? `Hide details of ${center.name}` : `View details of ${center.name}`}
              initial={false}
              animate={{ flexGrow: isOpen ? 0 : 1 }}
              whileTap={{ scale: 0.96 }}
              transition={DROP}
              style={PILL_STYLE}
              className={`${PILL_CLASS} basis-[52px] shrink-0 transition-none`}
            >
              {/* Light that sweeps across on hover */}
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-1/2 -translate-x-full -skew-x-12 bg-gradient-to-r from-transparent via-white to-transparent group-hover:translate-x-[300%] group-hover:transition-transform group-hover:duration-1000 motion-reduce:hidden"
              />
              <span
                className={`absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-300 ${
                  isOpen ? "-translate-y-3 opacity-0" : "delay-100"
                }`}
              >
                View details
              </span>
              <ChevronUp
                aria-hidden="true"
                className={`absolute left-1/2 top-1/2 -ml-2.5 -mt-2.5 h-5 w-5 transition-[opacity,transform] duration-500 ${
                  isOpen ? "" : "rotate-180 scale-50 opacity-0"
                }`}
              />
            </motion.button>

            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.a
                  key="book"
                  href={getAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  initial={{ flexGrow: 0, opacity: 0, marginLeft: 0 }}
                  animate={{ flexGrow: 1, opacity: 1, marginLeft: 10 }}
                  exit={{ flexGrow: 0, opacity: 0, marginLeft: 0 }}
                  whileTap={{ scale: 0.97 }}
                  transition={DROP}
                  style={PILL_STYLE}
                  className={`${PILL_CLASS} flex basis-0 items-center justify-center transition-none`}
                >
                  Book in the app
                </motion.a>
              )}
            </AnimatePresence>
          </div>

          {/* Thin light edge */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 border border-white/20 ${CARD_CORNERS}`}
          />
        </article>
      </motion.div>
    </MotionConfig>
  );
};
