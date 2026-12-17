/**
 * ❄️ CHRISTMAS UPDATE: the one place to turn it off.
 *
 * Off now:        set ENABLED to false.
 * Off by itself:  it stops showing after LAST_DAY (visitor's local date).
 * Remove fully:   delete the src/seasonal/christmas and public/music folders, then delete
 *                 the lines marked "CHRISTMAS" in src/components/HeroSection.tsx and
 *                 src/pages/Index.tsx.
 *
 * Sounds:         all in public/music. leberch-christmas is the song, voicebosch-ho-ho-ho is Santa speaking as
 *                 he flies past, and ho-ho-ho.mp3 is his laugh just before he appears ("santa - ho ho ho #1" by
 *                 canucklovingbrit, free to use commercially (CC0):
 *                 https://freesound.org/people/canucklovingbrit/sounds/110641/).
 *
 * While it is off, visitors don't download any of the Christmas code.
 * To preview it at any time, add ?christmas=on to the address (?christmas=off hides it).
 */
const ENABLED = true;
const LAST_DAY = { year: 2027, month: 1, day: 1 };

function shouldShow(): boolean {
  if (typeof window === "undefined") return false;
  const preview = new URLSearchParams(window.location.search).get("christmas");
  if (preview === "on") return true;
  if (preview === "off" || !ENABLED) return false;
  const { year, month, day } = LAST_DAY;
  return new Date() < new Date(year, month - 1, day + 1);
}

export const isChristmas = shouldShow();
