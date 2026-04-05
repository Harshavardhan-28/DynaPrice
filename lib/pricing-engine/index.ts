import type { Product } from "@/types/product";

export interface PricingRecommendation {
  productId: string;
  productName: string;
  currentPrice: number;
  suggestedPrice: number;
  adjustmentPercent: number;
  multiplier: number;
  demandScore: number;
  sentimentScore: number;
  rationale: string;
}

export interface PricingAlgorithmConfig {
  weight_sentiment: number;
  weight_demand: number;
  min_margin_percentage: number;
}

const clamp = (value: number, min: number, max: number): number => {
  return Math.min(max, Math.max(min, value));
};

const toMarginRatio = (minMarginPercentage: number): number => {
  return minMarginPercentage > 1 ? minMarginPercentage / 100 : minMarginPercentage;
};

const assertFiniteNumber = (value: number, fieldName: string): void => {
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid numeric value for '${fieldName}'.`);
  }
};

const buildRationale = (sentiment: number, demand: number): string => {
  if (sentiment > 0.1 && demand > 0.6) {
    return "High sentiment and demand support a price increase.";
  }

  if (sentiment < -0.1 && demand < 0.4) {
    return "Weak sentiment and demand indicate conservative pricing.";
  }

  if (sentiment < 0) {
    return "Negative sentiment offsets demand gains; keeping price disciplined.";
  }

  return "Balanced sentiment and demand suggest moderate optimization.";
};

export class PricingAlgorithm {
  weight_sentiment: number;
  weight_demand: number;
  min_margin_percentage: number;

  constructor(config: Partial<PricingAlgorithmConfig> = {}) {
    this.weight_sentiment = config.weight_sentiment ?? 0.2;
    this.weight_demand = config.weight_demand ?? 0.15;
    this.min_margin_percentage = config.min_margin_percentage ?? 5;

    assertFiniteNumber(this.weight_sentiment, "weight_sentiment");
    assertFiniteNumber(this.weight_demand, "weight_demand");
    assertFiniteNumber(this.min_margin_percentage, "min_margin_percentage");

    if (this.min_margin_percentage < 0) {
      throw new Error("'min_margin_percentage' cannot be negative.");
    }
  }

  normalizeDemand(views: number, maxViews: number): number {
    assertFiniteNumber(views, "views");
    assertFiniteNumber(maxViews, "maxViews");

    if (views < 0) {
      throw new Error("'views' cannot be negative.");
    }

    if (maxViews <= 0) {
      return 0;
    }

    return Number(clamp(views / maxViews, 0, 1).toFixed(4));
  }

  calculateDemandMultiplier(sentiment: number, demand: number): number {
    assertFiniteNumber(sentiment, "sentiment");
    assertFiniteNumber(demand, "demand");

    const safeSentiment = clamp(sentiment, -1, 1);
    const safeDemand = clamp(demand, 0, 1);

    const multiplier =
      1 + this.weight_sentiment * safeSentiment + this.weight_demand * safeDemand;

    // Multiplier should never make price non-positive.
    return Number(Math.max(multiplier, 0.01).toFixed(4));
  }

  calculateOptimalPrice(basePrice: number, multiplier: number): number {
    assertFiniteNumber(basePrice, "basePrice");
    assertFiniteNumber(multiplier, "multiplier");

    if (basePrice < 0) {
      throw new Error("'basePrice' cannot be negative.");
    }

    if (multiplier <= 0) {
      throw new Error("'multiplier' must be greater than zero.");
    }

    return Number((basePrice * multiplier).toFixed(4));
  }

  enforcePriceFloor(price: number, basePrice: number): number {
    assertFiniteNumber(price, "price");
    assertFiniteNumber(basePrice, "basePrice");

    if (basePrice < 0) {
      throw new Error("'basePrice' cannot be negative.");
    }

    const marginRatio = toMarginRatio(this.min_margin_percentage);
    const floorPrice = basePrice * (1 + marginRatio);

    return Number(Math.max(price, floorPrice).toFixed(4));
  }

  roundPrice(price: number): number {
    assertFiniteNumber(price, "price");

    if (price < 0) {
      throw new Error("'price' cannot be negative.");
    }

    const whole = Math.floor(price);
    const candidates = [
      whole + 0.95,
      whole + 0.99,
      Math.max(whole - 1, 0) + 0.95,
      Math.max(whole - 1, 0) + 0.99,
    ].filter((value) => value >= 0);

    let best = candidates[0] ?? 0;
    let smallestDistance = Math.abs(price - best);

    for (const candidate of candidates) {
      const distance = Math.abs(price - candidate);

      if (distance < smallestDistance) {
        best = candidate;
        smallestDistance = distance;
      }
    }

    return Number(best.toFixed(2));
  }

  calculateFinalPrice(
    product: Product,
    sentiment: number,
    views: number,
    maxViews: number,
  ): number {
    const demand = this.normalizeDemand(views, maxViews);
    const multiplier = this.calculateDemandMultiplier(sentiment, demand);
    const optimalPrice = this.calculateOptimalPrice(product.base_price, multiplier);
    const floorEnforcedPrice = this.enforcePriceFloor(optimalPrice, product.base_price);
    const roundedPrice = this.roundPrice(floorEnforcedPrice);
    const finalPrice = this.enforcePriceFloor(roundedPrice, product.base_price);

    return Number(finalPrice.toFixed(2));
  }
}

export const pricingAlgorithm = new PricingAlgorithm();

export const generatePricingRecommendations = (
  products: Product[],
  sentimentByProduct: Record<string, number> = {},
  algorithm: PricingAlgorithm = pricingAlgorithm,
): PricingRecommendation[] => {
  if (!Array.isArray(products) || products.length === 0) {
    return [];
  }

  const maxViews = Math.max(
    ...products.map((product) => product.page_views),
    0,
  );

  return products.map((product) => {
    const sentimentScore = sentimentByProduct[product.product_id] ?? 0;
    const demandScore = algorithm.normalizeDemand(product.page_views, maxViews);
    const multiplier = algorithm.calculateDemandMultiplier(sentimentScore, demandScore);
    const suggestedPrice = algorithm.calculateFinalPrice(
      product,
      sentimentScore,
      product.page_views,
      maxViews,
    );
    const adjustmentPercent = Number(
      (((suggestedPrice - product.base_price) / (product.base_price || 1)) * 100).toFixed(2),
    );

    return {
      productId: product.product_id,
      productName: product.product_name,
      currentPrice: Number(product.base_price.toFixed(2)),
      suggestedPrice,
      adjustmentPercent,
      multiplier,
      demandScore,
      sentimentScore,
      rationale: buildRationale(sentimentScore, demandScore),
    };
  });
};
