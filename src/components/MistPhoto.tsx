import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { createPhotoMist, type PhotoMist } from "@/lib/photo-mist";

interface MistPhotoProps {
  photo: string | undefined;
  mist: PhotoMist;
  onMist: (mist: PhotoMist) => void;
  /** Classes for the photo's resting and hover zoom. */
  zoomClass?: string;
  /** Shown when there is no photo, or it fails to load. */
  fallback: ReactNode;
}

/**
 * A photo, sharp at the top, dissolving into a blur of its own colours.
 * Fills the width of a `relative isolate overflow-hidden` parent.
 */
export const MistPhoto = ({ photo, mist, onMist, zoomClass = "", fallback }: MistPhotoProps) => {
  const [brokenPhotos, setBrokenPhotos] = useState<string[]>([]);
  const [loadedPhoto, setLoadedPhoto] = useState("");
  const hasPhoto = photo !== undefined && !brokenPhotos.includes(photo);

  return (
    <>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 aspect-[1/1.5]">
        <AnimatePresence initial={false}>
          {mist.url && (
            <motion.img
              key={mist.url}
              src={mist.url}
              alt=""
              draggable={false}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { delay: 0.5, duration: 0.3 } }}
              transition={{ duration: 0.6 }}
              className="absolute inset-0 h-full w-full max-w-none"
            />
          )}
        </AnimatePresence>
      </div>

      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 -z-10 aspect-[1/1.1] overflow-hidden [-webkit-mask-image:linear-gradient(to_bottom,black_48%,transparent_80%)] [mask-image:linear-gradient(to_bottom,black_48%,transparent_80%)]"
      >
        {hasPhoto ? (
          <AnimatePresence initial={false}>
            <motion.div
              key={photo}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6 }}
              className="absolute inset-0"
            >
              <img
                src={photo}
                alt=""
                crossOrigin="anonymous" // lets the mist read its colours
                loading="lazy"
                decoding="async"
                draggable={false}
                onLoad={(event) => {
                  onMist(createPhotoMist(event.currentTarget));
                  setLoadedPhoto(photo);
                }}
                onError={() => setBrokenPhotos((broken) => [...broken, photo])}
                className={`h-full w-full object-cover transition-[transform,opacity] duration-1000 ease-out motion-reduce:transition-none ${
                  loadedPhoto === photo ? "opacity-100" : "scale-110 opacity-0"
                } ${zoomClass}`}
              />
            </motion.div>
          </AnimatePresence>
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-neutral-500 to-neutral-700 pb-[10%]">
            {fallback}
          </div>
        )}
      </div>
    </>
  );
};
