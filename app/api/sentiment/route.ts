import { NextRequest, NextResponse } from "next/server";

import { dataManager } from "@/lib/data-manager";
import {
  aggregateSentimentByProduct,
  analyzeReviews,
} from "@/lib/sentiment-engine";
import type { Review } from "@/types/review";

const toReviewArray = (payload: unknown): Review[] => {
  if (Array.isArray(payload)) {
    return payload as Review[];
  }

  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;

    if (Array.isArray(record.reviews)) {
      return record.reviews as Review[];
    }
  }

  throw new Error("Invalid payload. Expected reviews[] or { reviews: [] }.");
};

const normalizeReviews = (reviews: Review[]): Review[] => {
  return reviews.map((review, index) => {
    if (!review || typeof review !== "object") {
      throw new Error(`Invalid review object at index ${index}.`);
    }

    const review_id = review.review_id?.trim();
    const product_id = review.product_id?.trim();
    const raw_text = review.raw_text?.trim();

    if (!review_id) {
      throw new Error(`Missing review_id at index ${index}.`);
    }

    if (!product_id) {
      throw new Error(`Missing product_id at index ${index}.`);
    }

    if (!raw_text) {
      throw new Error(`Missing raw_text at index ${index}.`);
    }

    return {
      review_id,
      product_id,
      raw_text,
      sentiment_score: review.sentiment_score,
      sentiment_label: review.sentiment_label,
    };
  });
};

const calculateSentimentIndex = (reviews: Review[]): number => {
  if (reviews.length === 0) {
    return 0;
  }

  const summary = aggregateSentimentByProduct(reviews);
  const aggregates = Object.values(summary);

  if (aggregates.length === 0) {
    return 0;
  }

  const totalWeightedSentiment = aggregates.reduce((sum, item) => {
    return sum + item.averageSentiment * item.reviewCount;
  }, 0);

  const totalReviews = aggregates.reduce((sum, item) => {
    return sum + item.reviewCount;
  }, 0);

  if (totalReviews === 0) {
    return 0;
  }

  return Number((totalWeightedSentiment / totalReviews).toFixed(4));
};

export async function GET() {
  const products = dataManager.getProducts();
  const reviews = dataManager.getReviews();
  const analyzedReviews = analyzeReviews(reviews);
  const sentimentByProduct = aggregateSentimentByProduct(analyzedReviews);

  const items = products.map((product) => {
    const summary = sentimentByProduct[product.product_id];

    if (!summary) {
      return {
        productId: product.product_id,
        productName: product.product_name,
        averageSentiment: 0,
        reviewCount: 0,
        label: "neutral" as const,
      };
    }

    return {
      productId: product.product_id,
      productName: product.product_name,
      averageSentiment: summary.averageSentiment,
      reviewCount: summary.reviewCount,
      label: summary.label,
    };
  });

  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json()) as unknown;
    const inputReviews = toReviewArray(payload);

    if (inputReviews.length === 0) {
      return NextResponse.json(
        {
          reviews: [],
          sentimentIndex: 0,
        },
        { status: 200 },
      );
    }

    const normalizedReviews = normalizeReviews(inputReviews);
    const analyzedReviews = analyzeReviews(normalizedReviews);
    const sentimentIndex = calculateSentimentIndex(analyzedReviews);

    return NextResponse.json(
      {
        reviews: analyzedReviews,
        sentimentIndex,
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        {
          error: "Invalid JSON payload.",
        },
        { status: 400 },
      );
    }

    const message =
      error instanceof Error
        ? error.message
        : "Unable to process sentiment analysis request.";

    return NextResponse.json(
      {
        error: message,
      },
      { status: 400 },
    );
  }
}
