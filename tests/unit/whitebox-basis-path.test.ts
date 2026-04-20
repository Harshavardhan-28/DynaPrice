import { describe, expect, it } from "vitest";

import {
  PricingAlgorithm,
  generatePricingRecommendations,
} from "@/lib/pricing-engine";

describe("White-box testing: basis path coverage", () => {
  const algorithm = new PricingAlgorithm();

  it("covers path: high sentiment and high demand", () => {
    const products = [
      {
        product_id: "p-high",
        product_name: "High Demand",
        base_price: 100,
        page_views: 100,
      },
    ];

    const result = generatePricingRecommendations(products, { "p-high": 0.7 }, algorithm);
    expect(result[0].rationale).toContain("High sentiment and demand");
  });

  it("covers path: low sentiment and low demand", () => {
    const products = [
      {
        product_id: "p-high-demand",
        product_name: "Reference",
        base_price: 120,
        page_views: 100,
      },
      {
        product_id: "p-low",
        product_name: "Low Demand",
        base_price: 100,
        page_views: 10,
      },
    ];

    const result = generatePricingRecommendations(products, { "p-low": -0.8 }, algorithm);
    const low = result.find((item) => item.productId === "p-low");

    expect(low?.rationale).toContain("Weak sentiment and demand");
  });

  it("covers path: negative sentiment but moderate/high demand", () => {
    const products = [
      {
        product_id: "p-negative",
        product_name: "Negative Sentiment",
        base_price: 100,
        page_views: 80,
      },
    ];

    const result = generatePricingRecommendations(products, { "p-negative": -0.02 }, algorithm);
    expect(result[0].rationale).toContain("Negative sentiment offsets demand gains");
  });

  it("covers default path: balanced sentiment and demand", () => {
    const products = [
      {
        product_id: "p-neutral",
        product_name: "Neutral",
        base_price: 100,
        page_views: 50,
      },
    ];

    const result = generatePricingRecommendations(products, { "p-neutral": 0.04 }, algorithm);
    expect(result[0].rationale).toContain("Balanced sentiment and demand");
  });

  it("covers conflict-detection path in transformToEntities", async () => {
    const { transformToEntities } = await import("@/lib/data-manager");

    const rows = [
      {
        product_id: "p1",
        product_name: "Widget",
        base_price: "10",
        page_views: "20",
        review_text: "Good",
      },
      {
        product_id: "p1",
        product_name: "Widget",
        base_price: "11",
        page_views: "20",
        review_text: "Still good",
      },
    ];

    expect(() => transformToEntities(rows)).toThrow("Conflicting product data for 'p1'");
  });
});
