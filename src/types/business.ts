export interface Review {
  author: string;
  rating: number | null;
  text: string;
  date: string;
}

export interface Business {
  name: string;
  rating: number | null;
  reviewCount: number | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  email: string | null;
  placeUrl: string | null;
  ownerName: string | null;
  category: string | null;
  location: string | null;
  // enriched fields
  mapCategory: string | null;   // category label shown on Maps (e.g. "Italian restaurant")
  priceLevel: string | null;    // "$" / "$$" / "$$$" etc.
  hours: string | null;         // opening hours summary
  coordinates: string | null;   // "lat,lng" extracted from Maps URL
  reviews: Review[];            // top reviews scraped from the detail page
}

export interface ScrapingResult {
  success: boolean;
  data?: Business[];
  error?: string;
}
