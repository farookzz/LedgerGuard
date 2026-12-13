
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";

import { Line, Bar } from "react-chartjs-2";
import type { MonthlyStat } from "../../data/analyticsData";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Tooltip,
  Legend,
  Filler
);

type Props = {
  rows: MonthlyStat[];
};

const monthLabel = (month: string) =>
  new Date(`${month}-01`).toLocaleString("en-IN", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: "bottom" as const,
    },
  },
};

export function InvoiceCountChart({ rows }: Props) {
  return (
    <Line
      data={{
        labels: rows.map((row) => monthLabel(row.month)),
        datasets: [
          {
            label: "Invoices",
            data: rows.map((row) => row.invoiceCount),
            borderColor: "#6366f1",
            backgroundColor: "rgba(99, 102, 241, 0.12)",
            fill: true,
            tension: 0.35,
          },
        ],
      }}
      options={chartOptions}
    />
  );
}

export function InvoiceAmountChart({ rows }: Props) {
  return (
    <Bar
      data={{
        labels: rows.map((row) => monthLabel(row.month)),
        datasets: [
          {
            label: "Invoice Amount",
            data: rows.map((row) => row.invoiceAmount),
            backgroundColor: "#818cf8",
            borderRadius: 6,
          },
        ],
      }}
      options={chartOptions}
    />
  );
}

export function LedgerFlowChart({ rows }: Props) {
  return (
    <Bar
      data={{
        labels: rows.map((row) => monthLabel(row.month)),
        datasets: [
          {
            label: "Debit",
            data: rows.map((row) => row.debit),
            backgroundColor: "#f59e0b",
            borderRadius: 4,
          },
          {
            label: "Credit",
            data: rows.map((row) => row.credit),
            backgroundColor: "#10b981",
            borderRadius: 4,
          },
        ],
      }}
      options={{
        ...chartOptions,
        scales: {
          x: { stacked: true },
          y: { stacked: true },
        },
      }}
    />
  );
}

// Backward compatibility for Dashboard.tsx
export function UsageChart({ rows }: Props) {
  return <InvoiceCountChart rows={rows} />;
}
