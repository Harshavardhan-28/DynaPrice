import vader from "vader-sentiment";

import type { Review, SentimentLabel } from "@/types/review";

export interface SentimentSummary {
  averageSentiment: number;
  reviewCount: number;
  label: SentimentLabel;
}

export const preprocessText = (text: string): string => {
  if (typeof text !== "string") {
    throw new Error("Review text must be a string.");
  }

  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

export const calculateCompoundScore = (text: string): number => {
  const normalizedText = preprocessText(text);

  if (normalizedText.length === 0) {
    return 0;
  }

  const result =
    vader.SentimentIntensityAnalyzer.polarity_scores(normalizedText);

  return Number(result.compound.toFixed(4));
};

export const categorizeSentiment = (score: number): SentimentLabel => {
  if (score > 0.05) {
    return "positive";
  }

  if (score < -0.05) {
    return "negative";
  }

  return "neutral";
};

export const analyzeReviews = (reviews: Review[]): Review[] => {
  if (!Array.isArray(reviews)) {
    throw new Error("Reviews must be an array.");
  }

  return reviews.map((review, index) => {
    if (typeof review.raw_text !== "string" || review.raw_text.trim().length === 0) {
      throw new Error(`Invalid review text at index ${index}.`);
    }

    const sentiment_score = calculateCompoundScore(review.raw_text);
    const sentiment_label = categorizeSentiment(sentiment_score);

    return {
      ...review,
      sentiment_score,
      sentiment_label,
    };
  });
};

export const aggregateSentiment = (reviews: Review[]): number => {
  if (!Array.isArray(reviews)) {
    throw new Error("Reviews must be an array.");
  }

  if (reviews.length === 0) {
    return 0;
  }

  const productIds = new Set(reviews.map((review) => review.product_id));

  if (productIds.size > 1) {
    throw new Error("aggregateSentiment expects reviews for a single product_id.");
  }

  const analyzedReviews = analyzeReviews(reviews);

  const total = analyzedReviews.reduce((sum, review) => {
    return sum + (review.sentiment_score ?? 0);
  }, 0);

  return Number((total / analyzedReviews.length).toFixed(4));
};

export const aggregateSentimentByProduct = (
  reviews: Review[],
): Record<string, SentimentSummary> => {
  const groupedReviews = new Map<string, Review[]>();

  for (const review of reviews) {
    const productReviews = groupedReviews.get(review.product_id) ?? [];
    productReviews.push(review);
    groupedReviews.set(review.product_id, productReviews);
  }

  const summary: Record<string, SentimentSummary> = {};

  groupedReviews.forEach((productReviews, productId) => {
    const averageSentiment = aggregateSentiment(productReviews);

    summary[productId] = {
      averageSentiment,
      reviewCount: productReviews.length,
      label: categorizeSentiment(averageSentiment),
    };
  });

  return summary;
};

// Backward-compatible aliases for existing module usage.
export const scoreSentiment = calculateCompoundScore;
export const getSentimentLabel = categorizeSentiment;
export const enrichReviewsWithSentiment = analyzeReviews;
