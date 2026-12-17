import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, SlidersHorizontal, X, Dumbbell, Filter, ArrowLeft } from "lucide-react";
import { CardRow } from "@/components/CardRow";
import { CategoryTiles } from "@/components/CategoryTiles";
import { CenterCard } from "@/components/CenterCard";
import { CARD_CORNERS } from "@/lib/mist-card";
import {
  CENTER_CATEGORIES,
  SOUTH_DELHI,
  fetchDelhiCenters,
  groupByCategory,
  isInArea,
  type DelhiCenter,
} from "@/lib/delhi-centers";

const ALL_AREAS = "All Localities";
/** Views other than a single category: a row per activity, or every centre in one grid. */
const VIEW_ROWS = "All Activities";
const VIEW_ALL = "All centres";
const CATEGORY_OPTIONS = [VIEW_ROWS, ...CENTER_CATEGORIES];

/** Cards shown at first, and added by each "Show more". */
const PAGE_SIZE = 12;
/** Cards in each activity row before its "See all" card. */
const ROW_SIZE = 10;

interface DelhiSearchPillProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onFilterClick: () => void;
  activeFilterCount: number;
  className?: string;
  onSearchSubmit?: () => void;
}

/**
 * ═════════════════════════════════════════════════════════════════
 * SEARCH PILL COMPONENT (Matching Image 1 reference exactly)
 * Translucent frosted glass capsule with:
 * - Magnifying glass icon on left
 * - "Where to?" headline and subtitle
 * - White circular button on right with SlidersHorizontal icon
 * ═════════════════════════════════════════════════════════════════
 */
export const DelhiSearchPill = ({
  searchQuery,
  onSearchChange,
  onFilterClick,
  activeFilterCount,
  className = "",
  onSearchSubmit,
}: DelhiSearchPillProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={`relative w-full max-w-xl mx-auto ${className}`}>
      <div
        onClick={() => inputRef.current?.focus()}
        className="group relative flex items-center justify-between rounded-full bg-black/90 backdrop-blur-xl border border-white/20 p-2 sm:p-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.65)] hover:border-white/40 transition-all duration-300 cursor-text"
      >
        {/* Left: Search Icon */}
        <div className="flex items-center gap-3 pl-3 sm:pl-4 flex-1 overflow-hidden">
          <Search className="w-5 h-5 sm:w-6 sm:h-6 text-white/90 shrink-0 group-hover:scale-110 transition-transform" />

          {/* Middle: Text / Input */}
          <div className="flex flex-col text-left flex-1 min-w-0 pr-2">
            <span className="text-white font-semibold text-sm sm:text-base leading-tight tracking-tight">
              Where to?
            </span>
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && onSearchSubmit) {
                  onSearchSubmit();
                }
              }}
              placeholder="Find your next fitness studio in Delhi..."
              className="bg-transparent text-white/90 placeholder:text-white/50 text-xs sm:text-sm font-normal outline-none border-none p-0 w-full focus:ring-0 truncate"
            />
          </div>

          {searchQuery && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSearchChange("");
              }}
              className="text-white/60 hover:text-white p-1 rounded-full text-xs hover:bg-white/10 transition-colors"
              title="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Right: Round White Filter Button (Image 1 reference) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onFilterClick();
          }}
          className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white flex items-center justify-center text-slate-950 shadow-lg hover:scale-105 active:scale-95 hover:bg-slate-100 transition-all duration-200 shrink-0 cursor-pointer"
          aria-label="Open filters"
          title="Filter centres"
        >
          <SlidersHorizontal className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2] text-slate-900" />
          {activeFilterCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-[10px] font-black text-black flex items-center justify-center shadow">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>
    </div>
  );
};

/**
 * ═════════════════════════════════════════════════════════════════
 * MAIN SECTION: DELHI CENTRES EXPLORER
 * Includes:
 * - Header with badge & subtitle
 * - Image 1 Search Pill
 * - Location pills and activity photo tiles
 * - Filter Drawer / Popover Modal
 * - Grid of expandable Center Cards
 * ═════════════════════════════════════════════════════════════════
 */
export const DelhiCentersSection = () => {
  const [centers, setCenters] = useState<DelhiCenter[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLocality, setSelectedLocality] = useState(ALL_AREAS);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [view, setView] = useState<string>(VIEW_ROWS); // VIEW_ROWS, VIEW_ALL or a category
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  const load = useCallback((signal?: AbortSignal) => {
    setStatus("loading");
    fetchDelhiCenters(signal)
      .then((list) => {
        setCenters(list);
        setStatus("ready");
      })
      .catch(() => {
        if (!signal?.aborted) setStatus("error");
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  // Start again from the first page whenever the results change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, selectedLocality, view]);

  // Areas that have centres: busiest first for the chips, A–Z for the filter window
  const { popularAreas, allAreas } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { area } of centers) if (area) counts.set(area, (counts.get(area) ?? 0) + 1);
    const byCount = [...counts].sort((a, b) => b[1] - a[1]).map(([area]) => area);
    return {
      popularAreas: [ALL_AREAS, SOUTH_DELHI, ...byCount.slice(0, 5)],
      allAreas: [ALL_AREAS, SOUTH_DELHI, ...[...byCount].sort((a, b) => a.localeCompare(b))],
    };
  }, [centers]);

  const isCategoryView = view !== VIEW_ROWS && view !== VIEW_ALL;
  const activeFilterCount = Number(selectedLocality !== ALL_AREAS) + Number(isCategoryView);

  const filteredCenters = useMemo(() => {
    const words = searchQuery.toLowerCase().split(/\s+/).filter(Boolean);
    return centers.filter((center) => {
      if (selectedLocality !== ALL_AREAS && !isInArea(center, selectedLocality)) return false;
      const text = [center.name, center.area, center.city, ...center.categories, ...center.amenities.map((a) => a.label)]
        .join(" ")
        .toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [centers, searchQuery, selectedLocality]);

  const categoryGroups = useMemo(() => groupByCategory(filteredCenters, centers), [filteredCenters, centers]);

  // Rows only help when there's plenty to browse; searches and short lists go straight to a grid
  const showRows = view === VIEW_ROWS && !searchQuery.trim() && filteredCenters.length > PAGE_SIZE;
  const gridCenters = isCategoryView
    ? categoryGroups.find((group) => group.name === view)?.centers ?? []
    : filteredCenters;
  const remaining = gridCenters.length - visibleCount;

  const contentRef = useRef<HTMLDivElement>(null);

  // "See all" is pressed far down the page, so bring the new grid into view
  const openSection = (id: string) => {
    setView(id);
    contentRef.current?.scrollIntoView({ block: "start" });
  };

  const handleResetFilters = () => {
    setSelectedLocality(ALL_AREAS);
    setSearchQuery("");
    setView(VIEW_ROWS);
  };

  return (
    <section
      id="delhi-centres"
      className="relative overflow-hidden py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-[#000000] text-slate-100 border-t border-white/[0.08]"
    >
      {/* Subtle warm amber atmospheric depth, completely free of blue */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-white/[0.015] blur-[140px] rounded-full pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-[400px] h-[300px] bg-amber-500/[0.03] blur-[140px] rounded-full pointer-events-none" />

      <div className="relative mx-auto max-w-7xl">
        {/* Search Pill & Filter Controls */}
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12">
          {/* ═══════════════════ SEARCH PILL ═══════════════════ */}
          <div>
            <DelhiSearchPill
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onFilterClick={() => setIsFilterModalOpen(true)}
              activeFilterCount={activeFilterCount}
            />
          </div>

          {/* Quick Filter Locality Chips */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {popularAreas.map(
              (locality) => {
                const isActive = selectedLocality === locality;
                return (
                  <button
                    key={locality}
                    type="button"
                    onClick={() => setSelectedLocality(locality)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer ${
                      isActive
                        ? "bg-amber-400 text-black shadow-md font-bold"
                        : "bg-[#141414] text-slate-300 border border-white/10 hover:border-white/30 hover:text-white"
                    }`}
                  >
                    {locality}
                  </button>
                );
              }
            )}
          </div>
        </div>

        {/* ═══════════════════ ACTIVITY TILES ═══════════════════ */}
        <div className="mb-10 sm:mb-14">
          {status === "ready" ? (
            <CategoryTiles
              groups={categoryGroups}
              selected={view}
              onSelect={(name) => setView((current) => (current === name ? VIEW_ROWS : name))}
            />
          ) : status === "loading" ? (
            <div aria-hidden="true" className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:gap-6">
              {CENTER_CATEGORIES.map((name) => (
                <div key={name} className={`aspect-[1/1.36] animate-pulse bg-neutral-800 lg:aspect-[1/1.22] ${CARD_CORNERS}`} />
              ))}
            </div>
          ) : null}
        </div>

        {/* Results Counter and Active Filter Tags */}
        <div ref={contentRef} className="mb-6 flex min-h-11 scroll-mt-28 flex-wrap items-center justify-between gap-4">
          <div role="status" className="text-xs sm:text-sm text-slate-400">
            {status === "ready" ? (
              <>
                <strong className="text-white font-bold">{gridCenters.length}</strong>{" "}
                {gridCenters.length === 1 ? "fitness centre" : "fitness centres"} in{" "}
                {selectedLocality === ALL_AREAS ? "Delhi" : selectedLocality}
                {isCategoryView && <> &middot; {view}</>}
              </>
            ) : status === "loading" ? (
              "Loading fitness centres…"
            ) : null}
            {status === "ready" && searchQuery && (
              <span>
                {" "}
                matching &ldquo;<span className="text-amber-300">{searchQuery}</span>&rdquo;
              </span>
            )}
          </div>

          {status === "ready" && (view !== VIEW_ROWS || activeFilterCount > 0) && (
            <button
              type="button"
              onClick={view !== VIEW_ROWS ? () => setView(VIEW_ROWS) : handleResetFilters}
              className="group/back flex h-11 cursor-pointer items-center gap-2 rounded-full bg-white/[0.08] px-5 text-sm font-medium text-white transition-colors hover:bg-white/[0.16]"
            >
              <ArrowLeft
                aria-hidden="true"
                className="h-4 w-4 transition-transform duration-300 group-hover/back:-translate-x-1"
              />
              {view !== VIEW_ROWS ? "All activities" : "All of Delhi"}
            </button>
          )}
        </div>

        {/* ═══════════════════ ACTIVITY ROWS / CARDS GRID ═══════════════════ */}
        {status === "loading" ? (
          <div aria-hidden="true" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 items-start gap-5 lg:gap-6">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className={`aspect-[1/1.35] animate-pulse bg-neutral-800 ${CARD_CORNERS}`} />
            ))}
          </div>
        ) : status === "error" ? (
          <div className="text-center py-16 px-4 rounded-3xl bg-[#0D0D0D] border border-white/10 max-w-md mx-auto">
            <h3 className="text-lg font-bold text-white">Centres didn&rsquo;t load</h3>
            <p className="text-sm text-slate-400 mt-2">Check your connection and try again.</p>
            <button
              type="button"
              onClick={() => load()}
              className="mt-5 px-5 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold transition-colors"
            >
              Try again
            </button>
          </div>
        ) : showRows ? (
          <div className="space-y-14 sm:space-y-16">
            {categoryGroups
              .filter((group) => group.centers.length > 0)
              .map(({ name, Icon, centers: list }) => (
                <CardRow key={name} title={name} Icon={Icon} total={list.length} onSeeAll={() => openSection(name)}>
                  {list.slice(0, ROW_SIZE).map((center, index) => (
                    <CenterCard key={center.id} center={center} index={index} />
                  ))}
                </CardRow>
              ))}
            <div className="text-center">
              <button
                type="button"
                onClick={() => openSection(VIEW_ALL)}
                className="cursor-pointer rounded-full bg-[#ECECEE] px-7 py-3.5 text-sm font-semibold text-neutral-950 transition-colors hover:bg-white"
              >
                View all {filteredCenters.length} centres
              </button>
            </div>
          </div>
        ) : gridCenters.length > 0 ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 items-start gap-5 lg:gap-6">
              {gridCenters.slice(0, visibleCount).map((center, index) => (
                <CenterCard key={center.id} center={center} index={index} />
              ))}
            </div>
            {remaining > 0 && (
              <div className="mt-10 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                  className="cursor-pointer rounded-full bg-[#ECECEE] px-7 py-3.5 text-sm font-semibold text-neutral-950 transition-colors hover:bg-white"
                >
                  Show more ({remaining} left)
                </button>
              </div>
            )}
          </>
        ) : (
          /* Empty State */
          <div className="text-center py-16 px-4 rounded-3xl bg-[#0D0D0D] border border-white/10 max-w-md mx-auto">
            <Dumbbell className="w-12 h-12 text-slate-500 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-white">No centres found</h3>
            <p className="text-sm text-slate-400 mt-2">
              Try adjusting your search query or filters to find partner centres in other Delhi areas.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-5 px-5 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold transition-colors"
            >
              View All Centres
            </button>
          </div>
        )}
      </div>

      {/* ═══════════════════ FILTER MODAL / DRAWER ═══════════════════ */}
      <AnimatePresence>
        {isFilterModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsFilterModalOpen(false)}
              className="absolute inset-0 bg-black/85 backdrop-blur-md"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.3 }}
              className="relative w-full max-w-lg rounded-[32px] bg-[#0E0E0E] border border-white/15 p-6 sm:p-7 shadow-2xl text-slate-100 z-10 overflow-hidden"
            >
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <Filter size={18} className="text-amber-400" />
                  <h3 className="text-lg font-black text-white">Filter Delhi Centres</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsFilterModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-[#1A1A1A] text-slate-300 hover:text-white flex items-center justify-center transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="py-5 space-y-6 max-h-[50vh] overflow-y-auto pr-1">
                {/* Activity Category Filter */}
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-2.5">
                    Activity / Training Style
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORY_OPTIONS.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setView(cat)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                          view === cat
                            ? "bg-amber-400 text-black font-bold"
                            : "bg-[#1A1A1A] text-slate-300 hover:bg-[#252525] border border-white/10"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Locality Filter */}
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-2.5">
                    Locality / Area
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {allAreas.map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => setSelectedLocality(loc)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                          selectedLocality === loc
                            ? "bg-amber-400 text-black font-bold"
                            : "bg-[#1A1A1A] text-slate-300 hover:bg-[#252525] border border-white/10"
                        }`}
                      >
                        {loc}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-4 py-2.5 rounded-full text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setIsFilterModalOpen(false)}
                  className="flex-1 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs uppercase tracking-wider transition-colors shadow-lg"
                >
                  Apply Filters ({gridCenters.length} centres)
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
};

export default DelhiCentersSection;
