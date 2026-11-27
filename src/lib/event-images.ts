/** The small picture shown with each event: a stock illustration, or the organizer's own approved upload. */

/** [key, description]. The files are public/stock/<key>.svg, drawn by scripts/make-stock-images.py. */
export const STOCK_IMAGES = [
  ["gathering", "Evening gathering with string lights"],
  ["coffee", "Two cups of coffee"],
  ["games", "Dice and game pieces"],
  ["hike", "Mountain trail"],
  ["meal", "Dinner plate and cutlery"],
  ["picnic", "Picnic blanket under a tree"],
  ["serve", "Basket with a heart"],
  ["study", "Open book"],
  ["music", "Music notes"],
  ["sports", "Volleyball and net"],
  ["trip", "Van in the mountains"],
  ["lake", "Boat on a lake at sunset"],
] as const;

export type StockKey = (typeof STOCK_IMAGES)[number][0];
export const isStockKey = (v: unknown): v is StockKey => STOCK_IMAGES.some(([k]) => k === v);

/** What an event gets when the organizer doesn't choose. */
const BY_FORMAT: Record<string, StockKey> = {
  MIXER: "gathering",
  GAME_NIGHT: "games",
  OUTDOORS: "hike",
  MEAL: "meal",
  SERVICE: "serve",
  SMALL_GROUP: "study",
  WORSHIP_SOCIAL: "music",
  SPORTS: "sports",
  TRIP: "trip",
  OTHER: "gathering",
};

export const stockSrc = (key: string) => `/stock/${key}.svg`;

/** The address of an event's picture. `uploadId` is the id of an uploaded thumbnail the viewer is allowed to see. */
export function eventImageSrc(event: { id: string; image: string | null; format: string }, uploadId?: string | null) {
  if (uploadId) return `/events/${event.id}/thumbnail?v=${uploadId}`;
  return stockSrc(isStockKey(event.image) ? event.image : (BY_FORMAT[event.format] ?? "gathering"));
}

// Uploaded thumbnails are cropped to this shape. The browser shrinks them before sending, which keeps the whole form
// (with a 4 MB attachment) inside the upload limit.
export const THUMB_WIDTH = 640;
export const THUMB_HEIGHT = 360;
export const MAX_THUMB_BYTES = 300 * 1024;
/** The largest picture the organizer may pick; it's shrunk before upload. */
export const MAX_THUMB_SOURCE_MB = 20;
