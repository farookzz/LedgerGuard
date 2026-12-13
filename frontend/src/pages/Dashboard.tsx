import { useOutletContext } from "react-router-dom";
import "./Dashboard.css";
import { analyticsData } from "../data/analyticsData";
import { UsageChart } from "../components/charts/AnalyticsCharts";

type Ctx = { tenant: string };

const stats = [
  { label: "Total Billed", value: "₹4,82,500" },
  { label: "Transactions", value: "1,248" },
  { label: "API Usage", value: "86,420 calls" },
  { label: "Failed", value: "12" },
];

const recent = [
  { id: "TXN-1001", date: "2026-11-08", amount: "₹12,000", status: "Success" },
  { id: "TXN-1002", date: "2026-11-08", amount: "₹4,500", status: "Pending" },
  { id: "TXN-1003", date: "2026-11-07", amount: "₹9,800", status: "Failed" },
  { id: "TXN-1004", date: "2026-11-07", amount: "₹22,300", status: "Success" },
];

export default function Dashboard() {
  const { tenant } = useOutletContext<Ctx>();
    const rows = [...(analyticsData[tenant] ?? [])]
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6);

  return (
    <div>
      <h1 className="db-title">Overview</h1>
      <p className="db-sub">
        Showing data for <strong>{tenant}</strong>
      </p>

      <section className="db-cards">
        {stats.map((s) => (
          <div className="db-card" key={s.label}>
            <span className="db-card-label">{s.label}</span>
            <span className="db-card-value">{s.value}</span>
          </div>
        ))}
      </section>

      <section className="db-panel">
        <h2>Usage trend</h2>
         {rows.length === 0 ? (
          <div className="db-chart-placeholder">No usage data available.</div>
        ) : (
          <UsageChart rows={rows} />
        )}
      </section>

      <section className="db-panel">
        <h2>Recent transactions</h2>
        <div className="db-table-wrap">
          <table className="db-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Date</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((t) => (
                <tr key={t.id}>
                  <td>{t.id}</td>
                  <td>{t.date}</td>
                  <td>{t.amount}</td>
                  <td>
                    <span className={`badge badge-${t.status.toLowerCase()}`}>
                      {t.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}