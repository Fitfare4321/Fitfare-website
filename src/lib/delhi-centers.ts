import {
  Activity,
  Award,
  Bath,
  Car,
  Check,
  Coffee,
  Cross,
  DoorOpen,
  Droplets,
  Dumbbell,
  Flame,
  Flower2,
  Lock,
  Music,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Swords,
  Wifi,
  type LucideIcon,
} from "lucide-react";

/** One record of public/data/gyms.json, written by scripts/fetch-gyms.cjs from the FitFare API. */
interface GymRecord {
  id: string;
  name: string;
  images: string[];
  location: {
    city: string;
    area: string;
    latitude: number | null;
    longitude: number | null;
    map_link: string | null;
  };
  amenities: string[];
}

export interface Amenity {
  label: string;
  Icon: LucideIcon;
}

export interface DelhiCenter {
  id: string;
  name: string;
  categories: CenterCategory[];
  /** Empty when the API's area isn't a usable place name. */
  area: string;
  city: string;
  images: string[];
  mapUrl: string;
  amenities: Amenity[];
}

export const CENTER_CATEGORIES = ["Gym & Fitness", "Yoga", "Dance & Zumba", "Martial Arts"] as const;
export type CenterCategory = (typeof CENTER_CATEGORIES)[number];

/**
 * The API has no category field, so activities are inferred from the centre's name.
 * A centre offering several ("Unbeatable GYM | MMA") belongs to each of them.
 */
function inferCategories(name: string): CenterCategory[] {
  const categories: CenterCategory[] = [];
  if (/yog/i.test(name)) categories.push("Yoga");
  if (/danc|zumba|aerobic|fit n twist|rockers|dqd/i.test(name)) categories.push("Dance & Zumba");
  if (/taekwondo|karate|martial|\bmma\b|boxing|dojang|fight/i.test(name)) categories.push("Martial Arts");
  if (categories.length === 0 || /\bgym\b|fitness (cent|hub)/i.test(name)) categories.push("Gym & Fitness");
  return categories;
}

/** Distinctive amenities first; ones nearly every centre has come last. */
const AMENITIES: Array<{ match: RegExp; label: string; Icon: LucideIcon }> = [
  { match: /steam/i, label: "Steam room", Icon: Flame },
  { match: /sauna/i, label: "Sauna", Icon: Flame },
  { match: /jacuzzi/i, label: "Jacuzzi", Icon: Bath },
  { match: /shower/i, label: "Showers", Icon: Droplets },
  { match: /yoga mat|yoga prop/i, label: "Yoga props", Icon: Sparkles },
  { match: /equipment|props/i, label: "Equipment", Icon: Dumbbell },
  { match: /posing/i, label: "Posing room", Icon: Award },
  { match: /towel/i, label: "Towels", Icon: Activity },
  { match: /locker/i, label: "Lockers", Icon: Lock },
  { match: /changing/i, label: "Changing room", Icon: DoorOpen },
  { match: /caf[eé]/i, label: "Cafeteria", Icon: Coffee },
  { match: /\bac\b|air.?condition/i, label: "AC", Icon: Snowflake },
  { match: /parking/i, label: "Parking", Icon: Car },
  { match: /wi-?fi/i, label: "WiFi", Icon: Wifi },
  { match: /wash\s?r?oom/i, label: "Washroom", Icon: Bath },
  { match: /cctv/i, label: "CCTV", Icon: ShieldCheck },
  { match: /first aid/i, label: "First aid", Icon: Cross },
];

/** Merges spelling variants ("Changing room", "Changing rooms") into one entry each. */
function normaliseAmenities(raw: string[]): Amenity[] {
  const ranked = new Map<string, { rank: number; amenity: Amenity }>();
  for (const name of raw) {
    const rank = AMENITIES.findIndex((a) => a.match.test(name));
    const amenity = rank >= 0 ? AMENITIES[rank] : { label: name, Icon: Check };
    ranked.set(amenity.label, {
      rank: rank >= 0 ? rank : AMENITIES.length,
      amenity: { label: amenity.label, Icon: amenity.Icon },
    });
  }
  return [...ranked.values()].sort((a, b) => a.rank - b.rank).map((r) => r.amenity);
}

/** Address fragments the API sometimes returns instead of a neighbourhood. */
function cleanArea(area: string): string {
  if (/^(metro|lift|central|tehsil)$/i.test(area) || /\d+\/\d+/.test(area)) return "";
  return area.charAt(0).toUpperCase() + area.slice(1);
}

const DELHI_CITIES = /^(new delhi|delhi|dwarka|badarpur)$/i;

/** Delhi city, not an unfinished profile, and not pinned somewhere else on the map. */
function isDelhiCenter({ location }: GymRecord): boolean {
  if (!DELHI_CITIES.test(location.city) || /^your area$/i.test(location.area)) return false;
  const { latitude: lat, longitude: lng } = location;
  if (lat == null || lng == null) return true;
  return lat > 28.3 && lat < 28.95 && lng > 76.8 && lng < 77.45;
}

function toDelhiCenters(records: GymRecord[]): DelhiCenter[] {
  // The same centre can be registered twice: same name and same Google Maps place.
  const unique = new Map<string, GymRecord>();
  for (const gym of records.filter(isDelhiCenter)) {
    const key = gym.location.map_link ? `${gym.name.toLowerCase()}|${gym.location.map_link}` : gym.id;
    const existing = unique.get(key);
    unique.set(
      key,
      existing ? { ...existing, amenities: [...existing.amenities, ...gym.amenities] } : gym
    );
  }

  return [...unique.values()]
    .map((gym) => {
      const area = cleanArea(gym.location.area);
      const query = [gym.name, area, gym.location.city].filter(Boolean).join(", ");
      return {
        id: gym.id,
        name: gym.name.replace(/^\+/, "").trim(),
        categories: inferCategories(gym.name),
        area,
        city: gym.location.city,
        images: gym.images,
        mapUrl:
          gym.location.map_link ??
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
        amenities: normaliseAmenities(gym.amenities),
      };
    })
    .sort((a, b) => Number(b.images.length > 0) - Number(a.images.length > 0));
}

export async function fetchDelhiCenters(signal?: AbortSignal): Promise<DelhiCenter[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/gyms.json`, { cache: "no-cache", signal });
  if (!res.ok) throw new Error(`Could not load centres (HTTP ${res.status})`);
  const data: { gyms: GymRecord[] } = await res.json();
  return toDelhiCenters(data.gyms);
}

export const SOUTH_DELHI = "South Delhi";

const SOUTH_DELHI_AREAS =
  /greater kailash|east of kailash|malviya nagar|mehrauli|saket|south extension|sainik farm|green park|ghitorni|dakshinpuri|khanpur|madangir|sangam vihar|okhla|jasola|sarita vihar|chhatarpur|nizamuddin|vasant kunj|safdarjung|lajpat nagar|bhogal|hauz khas|defence colony|madanpur khadar/i;

/** "South Delhi" covers a group of neighbourhoods; any other area matches exactly. */
export function isInArea(center: DelhiCenter, area: string): boolean {
  return area === SOUTH_DELHI ? SOUTH_DELHI_AREAS.test(center.area) : center.area === area;
}

export interface CategoryGroup {
  name: CenterCategory;
  Icon: LucideIcon;
  /** Photo for the category's tile. */
  cover: string | undefined;
  centers: DelhiCenter[];
}

/** Hand-picked tile photos: a centre's id and which of its photos to use. */
const CATEGORY_STYLE: Record<CenterCategory, { Icon: LucideIcon; coverId: string; coverPhoto: number }> = {
  "Gym & Fitness": { Icon: Dumbbell, coverId: "21c7778d-85e5-4a79-8a77-e611a991a6ee", coverPhoto: 0 },
  Yoga: { Icon: Flower2, coverId: "c2c8f330-36c2-4c10-a2a9-ea6f28cec09b", coverPhoto: 0 },
  "Dance & Zumba": { Icon: Music, coverId: "47da98ce-b9bc-425f-b0a5-f116af18b530", coverPhoto: 1 },
  "Martial Arts": { Icon: Swords, coverId: "a9b39466-0e75-40bd-9afa-26190470fcff", coverPhoto: 0 },
};

/**
 * Splits `centers` by activity. Covers come from `allCenters`, so they stay put while filtering
 * and fall back to another centre's photo if the picked centre leaves the platform.
 */
export function groupByCategory(centers: DelhiCenter[], allCenters: DelhiCenter[]): CategoryGroup[] {
  return CENTER_CATEGORIES.map((name) => {
    const { Icon, coverId, coverPhoto } = CATEGORY_STYLE[name];
    return {
      name,
      Icon,
      cover:
        allCenters.find((center) => center.id === coverId)?.images[coverPhoto] ??
        allCenters.find((center) => center.categories.includes(name) && center.images.length > 0)?.images[0],
      centers: centers.filter((center) => center.categories.includes(name)),
    };
  });
}
