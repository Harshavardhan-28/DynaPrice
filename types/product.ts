export interface Product {
  product_id: string;
  product_name: string;
  base_price: number;
  page_views: number;
  current_optimal_price?: number;
}
