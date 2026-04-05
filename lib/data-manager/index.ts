import Papa from "papaparse";

import type { Dataset } from "@/types/dataset";
import type { Product } from "@/types/product";
import type { Review } from "@/types/review";

type CsvRow = Record<string, unknown>;

const REQUIRED_COLUMNS = [
  "product_id",
  "product_name",
  "base_price",
  "page_views",
  "review_text",
] as const;

const toNonEmptyString = (value: unknown, field: string, rowIndex: number): string => {
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  throw new Error(`Invalid '${field}' at row ${rowIndex}.`);
};

const toNumber = (value: unknown, field: string, rowIndex: number): number => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number.parseFloat(value.trim());

    if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
      return parsed;
    }
  }

  throw new Error(`Invalid numeric value for '${field}' at row ${rowIndex}.`);
};

const parseCsvText = (csvText: string): CsvRow[] => {
  const parsed = Papa.parse<CsvRow>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });

  if (parsed.errors.length > 0) {
    throw new Error(`CSV parsing failed: ${parsed.errors[0].message}`);
  }

  const rows = parsed.data.filter((row) => {
    return Object.values(row).some((value) => {
      if (value == null) {
        return false;
      }

      return String(value).trim().length > 0;
    });
  });

  if (rows.length === 0) {
    throw new Error("CSV does not contain any valid data rows.");
  }

  return rows;
};

interface DataStore {
  products: Product[];
  reviews: Review[];
}

const store: DataStore = {
  products: [],
  reviews: [],
};

export const validateSchema = (data: unknown[]): boolean => {
  if (!Array.isArray(data) || data.length === 0) {
    return false;
  }

  return data.every((row) => {
    if (row == null || typeof row !== "object") {
      return false;
    }

    const rowKeys = Object.keys(row as Record<string, unknown>);
    const rowKeySet = new Set(rowKeys.map((key) => key.trim()));

    return REQUIRED_COLUMNS.every((requiredColumn) => {
      return rowKeySet.has(requiredColumn);
    });
  });
};

export const transformToEntities = (data: unknown[]): Dataset => {
  if (!validateSchema(data)) {
    throw new Error(
      `Invalid schema. Required columns: ${REQUIRED_COLUMNS.join(", ")}.`,
    );
  }

  const productMap = new Map<string, Product>();
  const reviewsByProduct = new Map<string, Review[]>();

  data.forEach((row, index) => {
    const rowData = row as Record<string, unknown>;
    const rowIndex = index + 2;

    const product_id = toNonEmptyString(rowData.product_id, "product_id", rowIndex);
    const product_name = toNonEmptyString(rowData.product_name, "product_name", rowIndex);
    const raw_text = toNonEmptyString(rowData.review_text, "review_text", rowIndex);

    const base_price = toNumber(rowData.base_price, "base_price", rowIndex);
    const page_views = toNumber(rowData.page_views, "page_views", rowIndex);

    if (base_price < 0) {
      throw new Error(`'base_price' cannot be negative at row ${rowIndex}.`);
    }

    if (page_views < 0 || !Number.isInteger(page_views)) {
      throw new Error(
        `'page_views' must be a non-negative integer at row ${rowIndex}.`,
      );
    }

    const existingProduct = productMap.get(product_id);

    if (!existingProduct) {
      productMap.set(product_id, {
        product_id,
        product_name,
        base_price,
        page_views,
      });
    } else {
      const hasConflict =
        existingProduct.product_name !== product_name ||
        existingProduct.base_price !== base_price ||
        existingProduct.page_views !== page_views;

      if (hasConflict) {
        throw new Error(
          `Conflicting product data for '${product_id}' at row ${rowIndex}.`,
        );
      }
    }

    const existingReviews = reviewsByProduct.get(product_id) ?? [];
    const review_id_value = rowData.review_id;
    const review_id =
      typeof review_id_value === "string" && review_id_value.trim().length > 0
        ? review_id_value.trim()
        : `${product_id}-review-${existingReviews.length + 1}`;

    existingReviews.push({
      review_id,
      product_id,
      raw_text,
    });

    reviewsByProduct.set(product_id, existingReviews);
  });

  const products = Array.from(productMap.values());
  const reviews = Array.from(reviewsByProduct.values()).flat();

  return {
    products,
    reviews,
  };
};

export const parseCSV = async (file: File): Promise<Dataset> => {
  if (!(file instanceof File)) {
    throw new Error("Invalid file input.");
  }

  const isCsvFile =
    file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv";

  if (!isCsvFile) {
    throw new Error("Invalid file format. Please upload a CSV file.");
  }

  const fileText = await file.text();

  if (fileText.trim().length === 0) {
    throw new Error("Uploaded file is empty.");
  }

  const rows = parseCsvText(fileText);

  if (!validateSchema(rows)) {
    throw new Error(
      `Invalid schema. Required columns: ${REQUIRED_COLUMNS.join(", ")}.`,
    );
  }

  return transformToEntities(rows);
};

export const ingestCsvPayload = (csvText: string): Dataset => {
  if (typeof csvText !== "string" || csvText.trim().length === 0) {
    throw new Error("Uploaded CSV text is empty.");
  }

  const rows = parseCsvText(csvText);
  return transformToEntities(rows);
};

export const dataManager = {
  setData(products: Product[], reviews: Review[]): void {
    store.products = [...products];
    store.reviews = [...reviews];
  },

  getProducts(): Product[] {
    return [...store.products];
  },

  getReviews(): Review[] {
    return [...store.reviews];
  },

  clear(): void {
    store.products = [];
    store.reviews = [];
  },
};
