import { NextRequest, NextResponse } from "next/server";

import {
  dataManager,
  transformToEntities,
  validateSchema,
} from "@/lib/data-manager";
import type { Dataset } from "@/types/dataset";

const REQUIRED_COLUMNS = [
  "product_id",
  "product_name",
  "base_price",
  "page_views",
  "review_text",
] as const;

const extractRowsFromPayload = (payload: unknown): unknown[] => {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;

    if (Array.isArray(record.data)) {
      return record.data;
    }

    if (Array.isArray(record.rows)) {
      return record.rows;
    }
  }

  throw new Error("Invalid payload. Expected an array or an object with a 'data' array.");
};

export async function GET() {
  return NextResponse.json(
    {
      items: dataManager.getProducts(),
    },
    { status: 200 },
  );
}

export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json()) as unknown;
    const rows = extractRowsFromPayload(payload);

    if (!validateSchema(rows)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid schema. Required columns: ${REQUIRED_COLUMNS.join(", ")}.`,
        },
        { status: 400 },
      );
    }

    const cleanedDataset: Dataset = transformToEntities(rows);
    dataManager.setData(cleanedDataset.products, cleanedDataset.reviews);

    return NextResponse.json(
      {
        success: true,
        data: cleanedDataset,
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid JSON payload.",
        },
        { status: 400 },
      );
    }

    const message = error instanceof Error ? error.message : "Failed to process dataset.";

    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status: 400 },
    );
  }
}
