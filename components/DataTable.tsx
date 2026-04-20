export interface DataTableRow {
  product_id: string;
  product_name: string;
  base_price: number;
  sentiment_score: number;
  sentiment_variance: number;
  page_views: number;
  recommended_price: number;
  anomaly_flag: boolean;
}

interface DataTableProps {
  rows: DataTableRow[];
}

const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);
};

export default function DataTable({ rows }: DataTableProps) {
  return (
    <section data-testid="pricing-results" className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900">Pricing Results</h2>
        <span className="text-sm text-slate-500">{rows.length} products</span>
      </div>

      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-slate-600">
          Upload a CSV to see sentiment and recommended pricing results.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table data-testid="results-table" className="min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-700">
                <th className="px-3 py-2 font-semibold">Product Name</th>
                <th className="px-3 py-2 font-semibold">Base Price</th>
                <th className="px-3 py-2 font-semibold">Sentiment Score</th>
                <th className="px-3 py-2 font-semibold">Sentiment Variance</th>
                <th className="px-3 py-2 font-semibold">Page Views</th>
                <th className="px-3 py-2 font-semibold">Recommended Price</th>
                <th className="px-3 py-2 font-semibold">Warning</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.product_id}
                  data-testid="result-row"
                  className={`border-b border-slate-100 text-slate-700 ${
                    row.anomaly_flag ? "bg-amber-50/70" : ""
                  }`}
                >
                  <td className="px-3 py-2 font-medium text-slate-900">{row.product_name}</td>
                  <td className="px-3 py-2">{formatCurrency(row.base_price)}</td>
                  <td className="px-3 py-2">{row.sentiment_score.toFixed(4)}</td>
                  <td className="px-3 py-2">{row.sentiment_variance.toFixed(4)}</td>
                  <td className="px-3 py-2">{row.page_views.toLocaleString()}</td>
                  <td className="px-3 py-2">{formatCurrency(row.recommended_price)}</td>
                  <td className="px-3 py-2">
                    {row.anomaly_flag ? (
                      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                        anomaly
                      </span>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
