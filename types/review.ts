export type SentimentLabel = "positive" | "neutral" | "negative";

export interface Review {
  review_id: string;
  product_id: string;
  raw_text: string;
  sentiment_score?: number;
  sentiment_label?: SentimentLabel;
}
