import { useState } from "react";
import { MotionConfig, motion } from "framer-motion";
import { Check } from "lucide-react";
import { MistPhoto } from "@/components/MistPhoto";
import { CARD_CORNERS, mistStyle } from "@/lib/mist-card";
import type { CategoryGroup } from "@/lib/delhi-centers";
import { NEUTRAL_MIST } from "@/lib/photo-mist";

const EASE = [0.16, 1, 0.3, 1] as const;

interface CategoryTileProps {
  group: CategoryGroup;
  index: number;
  isActive: boolean;
  isDimmed: boolean;
  onSelect: () => void;
}

const CategoryTile = ({ group, index, isActive, isDimmed, onSelect }: CategoryTileProps) => {
  const [mist, setMist] = useState(NEUTRAL_MIST);
  const { name, Icon, cover, centers } = group;
  const count = centers.length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 36, scale: 0.94 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.8, delay: index * 0.08, ease: EASE }}
      className="relative"
    >
      {/* Ring that glides from tile to tile */}
      {isActive && (
        <motion.span
          layoutId="category-ring"
          aria-hidden="true"
          transition={{ type: "spring", stiffness: 300, damping: 32 }}
          className={`absolute -inset-[5px] border-2 border-white ${CARD_CORNERS}`}
        />
      )}
      <motion.button
        type="button"
        aria-pressed={isActive}
        aria-label={`${name}, ${count} ${count === 1 ? "centre" : "centres"}`}
        onClick={onSelect}
        disabled={count === 0 && !isActive}
        whileTap={{ scale: 0.97 }}
        style={mistStyle(mist)}
        className={`group relative isolate block aspect-[1/1.36] w-full cursor-pointer overflow-hidden text-center outline-none transition-[background-color,opacity] duration-500 hover:opacity-100 focus-visible:ring-4 focus-visible:ring-white/70 disabled:cursor-default disabled:opacity-30 lg:aspect-[1/1.22] ${
          isDimmed ? "opacity-50" : "opacity-100"
        } ${CARD_CORNERS}`}
      >
        <MistPhoto
          photo={cover}
          mist={mist}
          onMist={setMist}
          zoomClass={isActive ? "scale-[1.06]" : "group-hover:scale-[1.08]"}
          fallback={<Icon className="h-12 w-12 text-white/40" strokeWidth={1.3} />}
        />
        <span className="absolute inset-x-0 bottom-0 flex flex-col items-center px-3 pb-5 sm:pb-6">
          <span className="text-balance text-base font-semibold leading-tight tracking-tight text-white min-[390px]:text-lg lg:text-[22px]">
            {name}
          </span>
          <span
            style={{
              backgroundImage: "linear-gradient(to bottom, var(--button-from), var(--button-to))",
              color: "var(--button-text)",
            }}
            className="mt-2.5 flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold tabular-nums transition-transform duration-500 ease-out group-hover:-translate-y-0.5 sm:mt-3 sm:px-4 sm:text-[13px]"
          >
            {isActive && <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.6} />}
            {count} {count === 1 ? "centre" : "centres"}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 border border-white/20 ${CARD_CORNERS}`}
        />
      </motion.button>
    </motion.div>
  );
};

interface CategoryTilesProps {
  groups: CategoryGroup[];
  /** Name of the selected category, if any. */
  selected: string;
  onSelect: (name: string) => void;
}

/** One photo tile per activity: 2 × 2 on phones, a single row from tablets up. */
export const CategoryTiles = ({ groups, selected, onSelect }: CategoryTilesProps) => {
  const hasSelection = groups.some((group) => group.name === selected);
  return (
    <MotionConfig reducedMotion="user">
      <div role="group" aria-label="Browse by activity" className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:gap-6">
        {groups.map((group, index) => (
          <CategoryTile
            key={group.name}
            group={group}
            index={index}
            isActive={group.name === selected}
            isDimmed={hasSelection && group.name !== selected}
            onSelect={() => onSelect(group.name)}
          />
        ))}
      </div>
    </MotionConfig>
  );
};
