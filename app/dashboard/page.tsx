"use client";

import Papa from "papaparse";
import { ChangeEvent, useEffect, useState } from "react";

import Charts from "@/components/Charts";
import DataTable, { type DataTableRow } from "@/components/DataTable";
import type { Dataset } from "@/types/dataset";
import type { Product } from "@/types/product";
import type { Review } from "@/types/review";

type PipelineStage =
  | "upload"
  | "extract"
  | "sentiment"
  | "pricing"
  | "merge"
  | "recalculate";

interface PricingControls {
  weight_sentiment: number;
  weight_demand: number;
  min_margin_percentage: number;
}

interface SentimentProductStats {
  sentiment_score: number;
  sentiment_variance: number;
  review_count: number;
  anomaly_flag: boolean;
}

interface CsvInputRow {
  product_id?: string;
  product_name?: string;
  base_price?: string | number;
  page_views?: string | number;
  review_text?: string;
}

interface CsvUploadRow {
  product_id: string;
  product_name: string;
  base_price: number;
  page_views: number;
  review_text: string;
}

interface UploadApiResponse {
  success: boolean;
  data?: Dataset;
  error?: string;
}

interface SentimentApiResponse {
  reviews?: Review[];
  sentimentIndex?: number;
  error?: string;
}

interface PricingApiResponse {
  products?: Product[];
  error?: string;
}

const DEFAULT_CONTROLS: PricingControls = {
  weight_sentiment: 0.2,
  weight_demand: 0.15,
  min_margin_percentage: 5,
};

const REQUIRED_COLUMNS = [
  "product_id",
  "product_name",
  "base_price",
  "page_views",
  "review_text",
] as const;

const SENTIMENT_VARIANCE_ANOMALY_THRESHOLD = 0.08;
const MIN_REVIEWS_FOR_ANOMALY = 2;

const clamp = (value: number, min: number, max: number): number => {
  return Math.min(max, Math.max(min, value));
};

const controlsAreEqual = (a: PricingControls, b: PricingControls): boolean => {
  return (
    a.weight_sentiment === b.weight_sentiment &&
    a.weight_demand === b.weight_demand &&
    a.min_margin_percentage === b.min_margin_percentage
  );
};

const buildSentimentStatsByProduct = (
  reviews: Review[],
): Record<string, SentimentProductStats> => {
  const groupedScores = reviews.reduce<Record<string, number[]>>((acc, review) => {
    const score = review.sentiment_score ?? 0;
    const list = acc[review.product_id] ?? [];
    list.push(score);
    acc[review.product_id] = list;
    return acc;
  }, {});

  return Object.keys(groupedScores).reduce<Record<string, SentimentProductStats>>(
    (acc, productId) => {
      const values = groupedScores[productId];
      const review_count = values.length;
      const sentiment_score =
        review_count > 0
          ? Number((values.reduce((sum, value) => sum + value, 0) / review_count).toFixed(4))
          : 0;

      const sentiment_variance =
        review_count > 0
          ? Number(
              (
                values.reduce((sum, value) => {
                  const diff = value - sentiment_score;
                  return sum + diff * diff;
                }, 0) / review_count
              ).toFixed(4),
            )
          : 0;

      const anomaly_flag =
        review_count >= MIN_REVIEWS_FOR_ANOMALY &&
        sentiment_variance >= SENTIMENT_VARIANCE_ANOMALY_THRESHOLD;

      acc[productId] = {
        sentiment_score,
        sentiment_variance,
        review_count,
        anomaly_flag,
      };

      return acc;
    },
    {},
  );
};

const mergeProductRows = (
  pricedProducts: Product[],
  sentimentStatsByProduct: Record<string, SentimentProductStats>,
): DataTableRow[] => {
  return pricedProducts.map((product) => ({
    product_id: product.product_id,
    product_name: product.product_name,
    base_price: product.base_price,
    page_views: product.page_views,
    sentiment_score: sentimentStatsByProduct[product.product_id]?.sentiment_score ?? 0,
    sentiment_variance: sentimentStatsByProduct[product.product_id]?.sentiment_variance ?? 0,
    anomaly_flag: sentimentStatsByProduct[product.product_id]?.anomaly_flag ?? false,
    recommended_price: product.current_optimal_price ?? product.base_price,
  }));
};

const parseCsvFile = (file: File): Promise<CsvUploadRow[]> => {
  return new Promise((resolve, reject) => {
    Papa.parse<CsvInputRow>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim(),
      complete: (results) => {
        if (results.errors.length > 0) {
          reject(new Error(results.errors[0].message));
          return;
        }

        const headers = new Set((results.meta.fields ?? []).map((field) => field.trim()));
        const missingColumns = REQUIRED_COLUMNS.filter((column) => !headers.has(column));

        if (missingColumns.length > 0) {
          reject(
            new Error(`Invalid schema. Missing columns: ${missingColumns.join(", ")}.`),
          );
          return;
        }

        try {
          const normalizedRows: CsvUploadRow[] = results.data.map((row, index) => {
            const rowNumber = index + 2;
            const product_id = (row.product_id ?? "").toString().trim();
            const product_name = (row.product_name ?? "").toString().trim();
            const review_text = (row.review_text ?? "").toString().trim();
            const base_price = Number.parseFloat((row.base_price ?? "").toString().trim());
            const page_views = Number.parseInt((row.page_views ?? "").toString().trim(), 10);

            if (!product_id || !product_name || !review_text) {
              throw new Error(`Missing required text fields in row ${rowNumber}.`);
            }

            if (!Number.isFinite(base_price) || base_price < 0) {
              throw new Error(`Invalid base_price in row ${rowNumber}.`);
            }

            if (!Number.isFinite(page_views) || page_views < 0) {
              throw new Error(`Invalid page_views in row ${rowNumber}.`);
            }

            return {
              product_id,
              product_name,
              base_price,
              page_views,
              review_text,
            };
          });

          if (normalizedRows.length === 0) {
            throw new Error("CSV is valid but contains no data rows.");
          }

          resolve(normalizedRows);
        } catch (error) {
          reject(error instanceof Error ? error : new Error("Invalid CSV rows."));
        }
      },
      error: (error) => {
        reject(new Error(error.message));
      },
    });
  });
};

export default function DashboardPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sourceProducts, setSourceProducts] = useState<Product[]>([]);
  const [sentimentStatsByProduct, setSentimentStatsByProduct] = useState<
    Record<string, SentimentProductStats>
  >({});
  const [rows, setRows] = useState<DataTableRow[]>([]);
  const [sentimentIndex, setSentimentIndex] = useState<number | null>(null);
  const [controls, setControls] = useState<PricingControls>(DEFAULT_CONTROLS);
  const [lastAppliedControls, setLastAppliedControls] = useState<PricingControls>(DEFAULT_CONTROLS);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [pipelineStage, setPipelineStage] = useState<PipelineStage | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const stageLabel: Record<PipelineStage, string> = {
    upload: "Uploading dataset",
    extract: "Extracting cleaned dataset",
    sentiment: "Analyzing sentiment",
    pricing: "Calculating optimal pricing",
    merge: "Merging final dashboard results",
    recalculate: "Applying manual override recalculation",
  };

  const callPricingApi = async (
    products: Product[],
    currentSentimentIndex: number,
    currentControls: PricingControls,
  ): Promise<Product[]> => {
    const pricingResponse = await fetch("/api/pricing", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        products,
        sentimentIndex: currentSentimentIndex,
        ...currentControls,
      }),
    });

    const pricingPayload = (await pricingResponse.json()) as PricingApiResponse;

    if (!pricingResponse.ok || !Array.isArray(pricingPayload.products)) {
      throw new Error(pricingPayload.error ?? "Pricing API failed.");
    }

    return pricingPayload.products;
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const handleControlChange =
    (field: keyof PricingControls) =>
    (event: ChangeEvent<HTMLInputElement>) => {
      const rawValue = Number.parseFloat(event.target.value);

      if (!Number.isFinite(rawValue)) {
        return;
      }

      let nextValue = rawValue;

      if (field === "weight_sentiment") {
        nextValue = clamp(rawValue, -1, 1);
      }

      if (field === "weight_demand") {
        nextValue = clamp(rawValue, 0, 1);
      }

      if (field === "min_margin_percentage") {
        nextValue = clamp(rawValue, 0, 100);
      }

      setControls((prev) => ({
        ...prev,
        [field]: Number(nextValue.toFixed(4)),
      }));
    };

  const handleProcessFile = async () => {
    if (!selectedFile) {
      setErrorMessage("Please select a CSV file first.");
      return;
    }

    try {
      setIsProcessing(true);
      setPipelineStage("upload");
      setErrorMessage(null);
      setSuccessMessage(null);

      const parsedRows = await parseCsvFile(selectedFile);

      // Step 2: call /api/upload
      const uploadResponse = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ data: parsedRows }),
      });

      const uploadPayload = (await uploadResponse.json()) as UploadApiResponse;

      if (!uploadResponse.ok || !uploadPayload.success || !uploadPayload.data) {
        throw new Error(uploadPayload.error ?? "Upload API failed.");
      }

      // Step 3: extract dataset
      setPipelineStage("extract");
      const dataset = uploadPayload.data;

      // Step 4: call /api/sentiment
      setPipelineStage("sentiment");
      const sentimentResponse = await fetch("/api/sentiment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reviews: dataset.reviews }),
      });

      const sentimentPayload =
        (await sentimentResponse.json()) as SentimentApiResponse;

      if (!sentimentResponse.ok || !Array.isArray(sentimentPayload.reviews)) {
        throw new Error(sentimentPayload.error ?? "Sentiment API failed.");
      }

      const analyzedReviews = sentimentPayload.reviews;
      const finalSentimentIndex = sentimentPayload.sentimentIndex ?? 0;
      const sentimentStats = buildSentimentStatsByProduct(analyzedReviews);

      setSourceProducts(dataset.products);
      setSentimentStatsByProduct(sentimentStats);

      // Step 5: call /api/pricing
      setPipelineStage("pricing");
      const pricedProducts = await callPricingApi(
        dataset.products,
        finalSentimentIndex,
        controls,
      );

      // Step 6: merge results
      setPipelineStage("merge");
      const tableRows = mergeProductRows(pricedProducts, sentimentStats);

      // Step 7: display final table + charts
      setRows(tableRows);
      setSentimentIndex(finalSentimentIndex);
      setLastAppliedControls(controls);
      setSuccessMessage(
        `Pipeline complete: ${tableRows.length} products processed across upload, sentiment, and pricing APIs.`,
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to process the uploaded CSV.";
      setErrorMessage(message);
    } finally {
      setIsProcessing(false);
      setPipelineStage(null);
    }
  };

  useEffect(() => {
    if (isProcessing) {
      return;
    }

    if (sourceProducts.length === 0 || sentimentIndex == null) {
      return;
    }

    if (controlsAreEqual(controls, lastAppliedControls)) {
      return;
    }

    const debounceId = setTimeout(() => {
      void (async () => {
        try {
          setIsRecalculating(true);
          setPipelineStage("recalculate");
          setErrorMessage(null);

          const pricedProducts = await callPricingApi(
            sourceProducts,
            sentimentIndex,
            controls,
          );

          setRows(mergeProductRows(pricedProducts, sentimentStatsByProduct));
          setLastAppliedControls(controls);
          setSuccessMessage("Manual override applied. Pricing recalculated in real time.");
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : "Failed to apply manual override settings.";
          setErrorMessage(message);
        } finally {
          setIsRecalculating(false);
          setPipelineStage(null);
        }
      })();
    }, 300);

    return () => {
      clearTimeout(debounceId);
    };
  }, [
    controls,
    isProcessing,
    lastAppliedControls,
    sentimentStatsByProduct,
    sentimentIndex,
    sourceProducts,
  ]);

  const anomalyRows = rows.filter((row) => row.anomaly_flag);

  return (
    <main data-testid="dashboard-page" className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 lg:px-10">
      <div className="mx-auto grid w-full max-w-7xl gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="h-fit rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:sticky lg:top-6">
          <h2 className="text-lg font-semibold text-slate-900">Admin Control Panel</h2>
          <p className="mt-2 text-sm text-slate-600">
            Manual Override: tune pricing weights and margin in real time.
          </p>

          <div className="mt-5 space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-slate-700">weight_sentiment</span>
              <input
                type="number"
                min={-1}
                max={1}
                step={0.01}
                value={controls.weight_sentiment}
                onChange={handleControlChange("weight_sentiment")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <span className="text-sm font-medium text-slate-700">weight_demand</span>
              <input
                type="number"
                min={0}
                max={1}
                step={0.01}
                value={controls.weight_demand}
                onChange={handleControlChange("weight_demand")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <span className="text-sm font-medium text-slate-700">min_margin_percentage</span>
              <input
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={controls.min_margin_percentage}
                onChange={handleControlChange("min_margin_percentage")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
        </aside>

        <section className="flex min-w-0 flex-col gap-6">
          <header>
            <h1 className="text-3xl font-bold tracking-tight">DynaPrice Dashboard</h1>
            <p className="mt-2 text-sm text-slate-600">
              Upload a CSV and run the pricing pipeline: upload → sentiment → pricing.
            </p>
          </header>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Upload Dataset</h2>
            <p className="mt-2 text-sm text-slate-600">
              Required columns: product_id, product_name, base_price, page_views, review_text.
            </p>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                data-testid="csv-file-input"
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-slate-700"
              />
              <button
                data-testid="run-pipeline-button"
                type="button"
                onClick={() => void handleProcessFile()}
                disabled={!selectedFile || isProcessing || isRecalculating}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isProcessing ? "Processing..." : "Run Pipeline"}
              </button>
            </div>

            {selectedFile ? (
              <p className="mt-3 text-sm text-slate-600">Selected file: {selectedFile.name}</p>
            ) : null}
          </section>

          {errorMessage ? (
            <p data-testid="pipeline-error" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorMessage}
            </p>
          ) : null}

          {successMessage ? (
            <p data-testid="pipeline-success" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              {successMessage}
            </p>
          ) : null}

          {(isProcessing || isRecalculating) && pipelineStage ? (
            <p className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-700">
              {stageLabel[pipelineStage]}...
            </p>
          ) : null}

          {sentimentIndex != null ? (
            <p className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
              Aggregated Sentiment Index: <span className="font-semibold">{sentimentIndex.toFixed(4)}</span>
            </p>
          ) : null}

          {anomalyRows.length > 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Warning: {anomalyRows.length} product
              {anomalyRows.length === 1 ? " is" : "s are"} flagged as anomaly due to high sentiment variance.
            </p>
          ) : null}

          <Charts rows={rows} />
          <DataTable rows={rows} />
        </section>
      </div>
    </main>
  );
}
