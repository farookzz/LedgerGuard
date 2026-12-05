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
import type { ChartOptions } from "chart.js";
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

type Props = { rows: MonthlyStat[] };

const num = new Intl.NumberFormat("en-IN");

const label = (m: string) =>
  new Date(`${m}-01`).toLocaleString("en-IN", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });

export function UsageChart({ rows }: Props) {
  const data = {
    labels: rows.map((r) => label(r.month)),
    datasets: [
      {
        label: "API calls",
        data: rows.map((r) => r.apiCalls),
        borderColor: "#1d4e89",
        backgroundColor: "rgba(29, 78, 137, 0.15)",
        fill: true,
        tension: 0.3,
      },
    ],
  };

  const options: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { callback: (v) => num.format(Number(v)) },
      },
    },
  };

  return (
    <div className="an-chart-box">
      <Line data={data} options={options} />
    </div>
  );
}

export function CostChart({ rows }: Props) {
  const data = {
    labels: rows.map((r) => label(r.month)),
    datasets: [
      {
        label: "Cost (INR)",
        data: rows.map((r) => r.cost),
        backgroundColor: "#0d9488",
        borderRadius: 4,
      },
    ],
  };

  const options: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      y: {
        beginAtZero: true,
        ticks: { callback: (v) => `₹${num.format(Number(v))}` },
      },
    },
  };

  return (
    <div className="an-chart-box">
      <Bar data={data} options={options} />
    </div>
  );
}

export function OutcomeChart({ rows }: Props) {
  const data = {
    labels: rows.map((r) => label(r.month)),
    datasets: [
      {
        label: "Successful",
        data: rows.map((r) => r.transactions - r.failed - r.rolledBack),
        backgroundColor: "#22c55e",
      },
      {
        label: "Failed",
        data: rows.map((r) => r.failed),
        backgroundColor: "#ef4444",
      },
      {
        label: "Rolled back",
        data: rows.map((r) => r.rolledBack),
        backgroundColor: "#f97316",
      },
    ],
  };

  const options: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: "bottom" } },
    scales: {
      x: { stacked: true },
      y: { stacked: true, beginAtZero: true },
    },
  };

  return (
    <div className="an-chart-box">
      <Bar data={data} options={options} />
    </div>
  );
}