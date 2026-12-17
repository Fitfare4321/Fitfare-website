import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Music } from "lucide-react";
import { QUIET_PLEASE } from "./santa-sound";

const SONG_URL = `${import.meta.env.BASE_URL}music/leberch-christmas-440431.mp3`;
const VOLUME = 0.4;
/** While Santa is talking. */
const QUIET_VOLUME = 0.13;
const FADE_MS = 900;
/** The song fades out at the end, so the next round starts this many seconds early and overlaps it. */
const OVERLAP = 2.8;

/** Plays the song round and round without a gap. Two players take turns. */
class LoopingSong {
  private players = [new Audio(SONG_URL), new Audio(SONG_URL)];
  private current = 0;
  private frame = 0;
  private volume = 0;

  constructor() {
    this.players.forEach((player, index) => {
      player.preload = "auto";
      player.volume = 0;
      player.addEventListener("timeupdate", () => {
        if (index === this.current && player.duration - player.currentTime < OVERLAP) this.next();
      });
      // In case the browser slept through the overlap
      player.addEventListener("ended", () => {
        if (index === this.current) this.next();
      });
    });
  }

  private next() {
    this.current = 1 - this.current;
    const player = this.players[this.current];
    player.currentTime = 0;
    player.volume = this.volume;
    player.play().catch(() => undefined);
  }

  async play() {
    await this.players[this.current].play();
    this.fadeTo(VOLUME);
  }

  /** Makes room for Santa's voice. */
  duck(isQuiet: boolean) {
    this.fadeTo(isQuiet ? QUIET_VOLUME : VOLUME);
  }

  stop() {
    this.fadeTo(0, () => this.pause());
  }

  pause() {
    cancelAnimationFrame(this.frame);
    this.players.forEach((player) => player.pause());
  }

  private fadeTo(volume: number, done?: () => void) {
    cancelAnimationFrame(this.frame);
    const from = this.volume;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / FADE_MS));
      this.volume = from + (volume - from) * t;
      this.players.forEach((player) => (player.volume = this.volume));
      if (t < 1) this.frame = requestAnimationFrame(step);
      else done?.();
    };
    this.frame = requestAnimationFrame(step);
  }
}

/**
 * Plays the Christmas song on repeat. It starts off, because browsers block sound until the visitor clicks,
 * and the file is only downloaded once they do.
 */
const MusicButton = () => {
  const songRef = useRef<LoopingSong | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLabelOpen, setIsLabelOpen] = useState(false);
  const [isAtFooter, setIsAtFooter] = useState(false);

  const toggle = async () => {
    setIsLabelOpen(false);
    if (isPlaying) {
      setIsPlaying(false);
      songRef.current?.stop();
      return;
    }
    songRef.current ??= new LoopingSong();
    setIsPlaying(true);
    try {
      await songRef.current.play();
    } catch {
      setIsPlaying(false);
    }
  };

  // Introduce the button once, then shrink it to an icon
  useEffect(() => {
    const open = setTimeout(() => setIsLabelOpen(true), 2600);
    const close = setTimeout(() => setIsLabelOpen(false), 9000);
    return () => {
      clearTimeout(open);
      clearTimeout(close);
    };
  }, []);

  // Quiet while the visitor is in another tab, and when they leave the page
  useEffect(() => {
    if (!isPlaying) return;
    const onVisibility = () => {
      if (document.hidden) songRef.current?.pause();
      else songRef.current?.play().catch(() => setIsPlaying(false));
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [isPlaying]);
  useEffect(() => () => songRef.current?.pause(), []);

  useEffect(() => {
    if (!isPlaying) return;
    let timer: ReturnType<typeof setTimeout>;
    const onQuiet = (event: Event) => {
      clearTimeout(timer);
      songRef.current?.duck(true);
      timer = setTimeout(() => songRef.current?.duck(false), (event as CustomEvent<number>).detail * 1000);
    };
    window.addEventListener(QUIET_PLEASE, onQuiet);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(QUIET_PLEASE, onQuiet);
    };
  }, [isPlaying]);

  // Make room for the footer's "Back to top" button
  useEffect(() => {
    const footer = document.getElementById("footer");
    if (!footer) return;
    const observer = new IntersectionObserver(([entry]) => setIsAtFooter(entry.isIntersecting), { threshold: 0.4 });
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  const showLabel = isLabelOpen && !isPlaying;

  return (
    <motion.button
      type="button"
      onClick={toggle}
      aria-pressed={isPlaying}
      aria-label={isPlaying ? "Turn Christmas music off" : "Play Christmas music"}
      initial={{ scale: 0 }}
      animate={{ scale: 1, y: isAtFooter ? -68 : 0 }}
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.94 }}
      transition={{ type: "spring", stiffness: 260, damping: 22, delay: isLabelOpen || isPlaying || isAtFooter ? 0 : 0.2 }}
      className={`xmas-music fixed bottom-28 right-5 z-[45] flex h-12 min-w-12 cursor-pointer items-center justify-center rounded-full border text-sm font-semibold text-white transition-colors duration-500 sm:right-6 md:bottom-8 ${
        isPlaying ? "is-playing border-[#ff9d8f]/60 bg-[#b3202c]" : "border-white/25 bg-[#14181f] hover:bg-[#1f2530]"
      }`}
    >
      <span className="flex h-12 w-[46px] shrink-0 items-center justify-center">
        {isPlaying ? (
          <span aria-hidden="true" className="flex h-4 items-end gap-[3px]">
            {[0, 1, 2, 3].map((bar) => (
              <span key={bar} className="xmas-eq h-full w-[3px] rounded-full bg-white" style={{ animationDelay: `${bar * -0.27}s` }} />
            ))}
          </span>
        ) : (
          <Music aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
        )}
      </span>
      <AnimatePresence initial={false}>
        {showLabel && (
          <motion.span
            aria-hidden="true"
            initial={{ width: 0 }}
            animate={{ width: "auto" }}
            exit={{ width: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden whitespace-nowrap"
          >
            <span className="pr-5">Play Christmas music</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

export default MusicButton;
