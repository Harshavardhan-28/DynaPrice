import type { Product } from "@/types/product";
import type { Review } from "@/types/review";

export interface Dataset {
  products: Product[];
  reviews: Review[];
}
