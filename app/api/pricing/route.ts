import { NextRequest, NextResponse } from "next/server";

import { dataManager } from "@/lib/data-manager";
import {
  generatePricingRecommendations,
  PricingAlgorithm,
  pricingAlgorithm,
} from "@/lib/pricing-engine";
import type { Product } from "@/types/product";

interface PricingRequestBody {
  products: Product[];
  sentimentIndex: number;
  weight_sentiment?: number;
  weight_demand?: number;
  min_margin_percentage?: number;
}

const resolvePricingAlgorithm = (body: PricingRequestBody): PricingAlgorithm => {
  const {
    weight_sentiment,
    weight_demand,
    min_margin_percentage,
  } = body;

  const hasOverrideControls =
    weight_sentiment != null ||
    weight_demand != null ||
    min_margin_percentage != null;

  if (!hasOverrideControls) {
    return pricingAlgorithm;
  }

  if (weight_sentiment != null && !Number.isFinite(weight_sentiment)) {
    throw new Error("'weight_sentiment' must be a number.");
  }

  if (weight_demand != null && !Number.isFinite(weight_demand)) {
    throw new Error("'weight_demand' must be a number.");
  }

  if (min_margin_percentage != null && !Number.isFinite(min_margin_percentage)) {
    throw new Error("'min_margin_percentage' must be a number.");
  }

  return new PricingAlgorithm({
    weight_sentiment,
    weight_demand,
    min_margin_percentage,
  });
};

const validateProduct = (product: Product, index: number): void => {
  if (!product || typeof product !== "object") {
    throw new Error(`Invalid product payload at index ${index}.`);
  }

  if (typeof product.product_id !== "string" || product.product_id.trim().length === 0) {
    throw new Error(`Missing or invalid product_id at index ${index}.`);
  }

  if (
    typeof product.product_name !== "string" ||
    product.product_name.trim().length === 0
  ) {
    throw new Error(`Missing or invalid product_name at index ${index}.`);
  }

  if (!Number.isFinite(product.base_price) || product.base_price < 0) {
    throw new Error(`Invalid base_price at index ${index}.`);
  }

  if (
    !Number.isFinite(product.page_views) ||
    product.page_views < 0 ||
    !Number.isInteger(product.page_views)
  ) {
    throw new Error(`Invalid page_views at index ${index}.`);
  }
};

export async function GET() {
  const products = dataManager.getProducts();

  return NextResponse.json({
    items: generatePricingRecommendations(products),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as PricingRequestBody;

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        {
          error: "Invalid payload.",
        },
        { status: 400 },
      );
    }

    const { products, sentimentIndex } = body;
    const activePricingAlgorithm = resolvePricingAlgorithm(body);

    if (!Array.isArray(products)) {
      return NextResponse.json(
        {
          error: "'products' must be an array.",
        },
        { status: 400 },
      );
    }

    if (!Number.isFinite(sentimentIndex)) {
      return NextResponse.json(
        {
          error: "'sentimentIndex' must be a number.",
        },
        { status: 400 },
      );
    }

    if (products.length === 0) {
      return NextResponse.json({ products: [] }, { status: 200 });
    }

    products.forEach((product, index) => validateProduct(product, index));

    const maxViews = Math.max(...products.map((product) => product.page_views), 0);

    const updatedProducts: Product[] = products.map((product) => {
      const current_optimal_price = activePricingAlgorithm.calculateFinalPrice(
        product,
        sentimentIndex,
        product.page_views,
        maxViews,
      );

      return {
        ...product,
        current_optimal_price,
      };
    });

    return NextResponse.json({ products: updatedProducts }, { status: 200 });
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
      error instanceof Error ? error.message : "Failed to calculate product prices.";

    return NextResponse.json(
      {
        error: message,
      },
      { status: 400 },
    );
  }
}
