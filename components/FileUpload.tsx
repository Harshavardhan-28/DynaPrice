"use client";

import axios from "axios";
import Papa from "papaparse";
import {
  ChangeEvent,
  DragEvent,
  useRef,
  useState,
} from "react";

import type { Product } from "@/types/product";

interface FileUploadProps {
  onUploadSuccess: (products: Product[]) => void;
}

type StatusMessage =
  | {
      type: "success" | "error";
      text: string;
    }
  | null;

const REQUIRED_COLUMNS = [
  "product_id",
  "product_name",
  "base_price",
  "page_views",
  "review_text",
] as const;

interface RawCsvRow {
  product_id?: string;
  product_name?: string;
  base_price?: string;
  page_views?: string;
  review_text?: string;
  [key: string]: string | undefined;
}

interface ParsedUploadRow {
  product_id: string;
  product_name: string;
  base_price: number;
  page_views: number;
  review_text: string;
}

interface UploadApiResponse {
  message: string;
  products?: Product[];
  reviewsCount?: number;
}

const getMissingColumns = (columns?: string[]): string[] => {
  const normalized = new Set((columns ?? []).map((column) => column.trim()));

  return REQUIRED_COLUMNS.filter((column) => !normalized.has(column));
};

const extractCsvFile = (files: FileList): File | null => {
  const candidate = Array.from(files).find((file) => {
    return file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv";
  });

  return candidate ?? null;
};

export default function FileUpload({ onUploadSuccess }: FileUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [statusMessage, setStatusMessage] = useState<StatusMessage>(null);

  const setFile = (file: File | null) => {
    setSelectedFile(file);
    setStatusMessage(null);
  };

  const handleFileSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragActive(false);

    const droppedFile = extractCsvFile(event.dataTransfer.files);

    if (!droppedFile) {
      setStatusMessage({
        type: "error",
        text: "Drop a valid CSV file.",
      });
      return;
    }

    setFile(droppedFile);
  };

  const validateAndNormalizeRows = (rows: RawCsvRow[]): ParsedUploadRow[] => {
    const parsedRows: ParsedUploadRow[] = [];

    rows.forEach((row, index) => {
      const productId = (row.product_id ?? "").trim();
      const productName = (row.product_name ?? "").trim();
      const reviewText = (row.review_text ?? "").trim();
      const basePrice = Number.parseFloat((row.base_price ?? "").trim());
      const pageViews = Number.parseInt((row.page_views ?? "").trim(), 10);

      if (
        productId.length === 0 ||
        productName.length === 0 ||
        reviewText.length === 0 ||
        Number.isNaN(basePrice) ||
        Number.isNaN(pageViews)
      ) {
        throw new Error(
          `Invalid data in row ${index + 2}. Ensure required fields are non-empty and numeric fields are valid.`,
        );
      }

      parsedRows.push({
        product_id: productId,
        product_name: productName,
        base_price: basePrice,
        page_views: pageViews,
        review_text: reviewText,
      });
    });

    return parsedRows;
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setStatusMessage({
        type: "error",
        text: "Select a CSV file to continue.",
      });
      return;
    }

    setIsUploading(true);
    setStatusMessage(null);

    Papa.parse<RawCsvRow>(selectedFile, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          if (results.errors.length > 0) {
            throw new Error(results.errors[0].message);
          }

          const missingColumns = getMissingColumns(results.meta.fields);

          if (missingColumns.length > 0) {
            throw new Error(
              `Invalid schema. Missing columns: ${missingColumns.join(", ")}.`,
            );
          }

          const parsedRows = validateAndNormalizeRows(results.data);

          if (parsedRows.length === 0) {
            throw new Error("CSV is valid but does not contain data rows.");
          }

          const formData = new FormData();
          formData.append("file", selectedFile);
          formData.append("parsed_data", JSON.stringify(parsedRows));

          const { data } = await axios.post<UploadApiResponse>(
            "/api/upload",
            formData,
            {
              headers: {
                "Content-Type": "multipart/form-data",
              },
            },
          );

          onUploadSuccess(data.products ?? []);

          setStatusMessage({
            type: "success",
            text:
              typeof data.reviewsCount === "number"
                ? `${data.message} ${data.reviewsCount} review entries analyzed.`
                : data.message,
          });
        } catch (error) {
          if (axios.isAxiosError<{ message?: string }>(error)) {
            setStatusMessage({
              type: "error",
              text: error.response?.data?.message ?? "Upload failed.",
            });
          } else if (error instanceof Error) {
            setStatusMessage({
              type: "error",
              text: error.message,
            });
          } else {
            setStatusMessage({
              type: "error",
              text: "Upload failed.",
            });
          }
        } finally {
          setIsUploading(false);
        }
      },
      error: (error) => {
        setStatusMessage({
          type: "error",
          text: error.message,
        });
        setIsUploading(false);
      },
    });
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-900">Upload Product Reviews</h2>
      <p className="mt-2 text-sm text-slate-600">
        Required columns: product_id, product_name, base_price, page_views, review_text.
      </p>

      <div
        role="button"
        tabIndex={0}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragActive(true);
        }}
        onDragLeave={() => setIsDragActive(false)}
        onDrop={handleDrop}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`mt-4 rounded-lg border-2 border-dashed p-6 text-center transition ${
          isDragActive
            ? "border-emerald-500 bg-emerald-50"
            : "border-slate-300 bg-slate-50 hover:border-slate-400"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileSelection}
          className="hidden"
        />
        <p className="text-sm font-medium text-slate-700">
          Drag and drop a CSV file here, or click to browse.
        </p>
        {selectedFile ? (
          <p className="mt-2 text-sm text-slate-600">Selected: {selectedFile.name}</p>
        ) : null}
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileSelection}
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-slate-700"
        />

        <button
          type="button"
          onClick={handleUpload}
          disabled={!selectedFile || isUploading}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isUploading ? "Uploading..." : "Upload CSV"}
        </button>
      </div>

      {statusMessage ? (
        <p
          className={`mt-3 rounded-md px-3 py-2 text-sm ${
            statusMessage.type === "success"
              ? "bg-emerald-50 text-emerald-700"
              : "bg-red-50 text-red-700"
          }`}
        >
          {statusMessage.text}
        </p>
      ) : null}
    </section>
  );
}
