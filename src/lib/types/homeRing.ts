/** Most products the home page ring shows (and the owner can pick). */
export const HOME_RING_MAX = 6;
/** Fewest picked products that make the ring look right; fewer and the page keeps its automatic choice. */
export const HOME_RING_MIN = 3;

/** A product as the home ring admin card lists and searches it. */
export interface HomeRingProduct {
  id: string;
  name: string;
  image_url: string | null;
  /** Selling price (the discounted price when there is one). */
  price: number;
}
