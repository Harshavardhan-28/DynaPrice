import { describe, expect, it } from "vitest";

import { transformToEntities, validateSchema } from "@/lib/data-manager";
import { PricingAlgorithm } from "@/lib/pricing-engine";
import { categorizeSentiment } from "@/lib/sentiment-engine";

describe("Black-box testing: equivalence partitioning and boundary values", () => {
  it("accepts valid schema and rejects invalid schema partitions", () => {
    const valid = [
      {
        product_id: "p1",
        product_name: "Widget",
        base_price: "10",
        page_views: "50",
        review_text: "Good",
      },
    ];

    const missingColumn = [
      {
        product_id: "p1",
        product_name: "Widget",
        base_price: "10",
        page_views: "50",
      },
    ];

    expect(validateSchema(valid)).toBe(true);
    expect(validateSchema(missingColumn as unknown[])).toBe(false);
    expect(validateSchema([])).toBe(false);
  });

  it("enforces numeric boundaries for normalizeDemand", () => {
    const algorithm = new PricingAlgorithm();

    expect(algorithm.normalizeDemand(0, 100)).toBe(0);
    expect(algorithm.normalizeDemand(100, 100)).toBe(1);
    expect(algorithm.normalizeDemand(150, 100)).toBe(1);
    expect(algorithm.normalizeDemand(10, 0)).toBe(0);
    expect(() => algorithm.normalizeDemand(-1, 10)).toThrow("'views' cannot be negative");
  });

  it("checks sentiment boundary points around neutral thresholds", () => {
    expect(categorizeSentiment(0.0501)).toBe("positive");
    expect(categorizeSentiment(0.05)).toBe("neutral");
    expect(categorizeSentiment(0)).toBe("neutral");
    expect(categorizeSentiment(-0.05)).toBe("neutral");
    expect(categorizeSentiment(-0.0501)).toBe("negative");
  });

  it("rejects invalid value partitions in entity transformation", () => {
    const invalidRows = [
      {
        product_id: "p1",
        product_name: "Widget",
        base_price: "-5",
        page_views: "30",
        review_text: "Bad",
      },
    ];

    expect(() => transformToEntities(invalidRows)).toThrow("'base_price' cannot be negative");
  });
});
