"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { DataTableRow } from "@/components/DataTable";

interface ChartsProps {
  rows: DataTableRow[];
}

const toNumber = (value: unknown): number => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  if (Array.isArray(value) && value.length > 0) {
    return toNumber(value[0]);
  }

  return 0;
};

const toSeriesName = (name: unknown): string => {
  if (typeof name === "string") {
    return name;
  }

  if (typeof name === "number") {
    return String(name);
  }

  return "Value";
};

const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
};

export default function Charts({ rows }: ChartsProps) {
  if (rows.length === 0) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Visual Insights</h2>
        <p className="mt-2 text-sm text-slate-600">
          Upload data to view Sentiment vs Price and Page Views vs Price charts.
        </p>
      </section>
    );
  }

  return (
    <section className="grid gap-6 lg:grid-cols-2">
      <article className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Sentiment vs Price</h2>
        <p className="mt-2 text-sm text-slate-600">
          Sentiment score is shown on the left axis and recommended price on the right axis.
        </p>

        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="product_name" hide={rows.length > 8} />
              <YAxis yAxisId="left" domain={[-1, 1]} />
              <YAxis yAxisId="right" orientation="right" />
              <Tooltip
                formatter={(value, name) => {
                  const numericValue = toNumber(value);
                  const seriesName = toSeriesName(name);

                  if (seriesName.toLowerCase().includes("price")) {
                    return [formatCurrency(numericValue), seriesName];
                  }

                  return [numericValue.toFixed(4), seriesName];
                }}
              />
              <Legend />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="sentiment_score"
                name="Sentiment Score"
                stroke="#2563eb"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="recommended_price"
                name="Recommended Price"
                stroke="#f97316"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </article>

      <article className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Page Views vs Price</h2>
        <p className="mt-2 text-sm text-slate-600">
          Demand (page views) is shown against recommended product price.
        </p>

        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="product_name" hide={rows.length > 8} />
              <YAxis yAxisId="left" />
              <YAxis yAxisId="right" orientation="right" />
              <Tooltip
                formatter={(value, name) => {
                  const numericValue = toNumber(value);
                  const seriesName = toSeriesName(name);

                  if (seriesName.toLowerCase().includes("price")) {
                    return [formatCurrency(numericValue), seriesName];
                  }

                  return [numericValue.toLocaleString(), seriesName];
                }}
              />
              <Legend />
              <Bar yAxisId="left" dataKey="page_views" name="Page Views" fill="#0ea5e9" />
              <Bar
                yAxisId="right"
                dataKey="recommended_price"
                name="Recommended Price"
                fill="#22c55e"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </article>
    </section>
  );
}
