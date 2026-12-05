import { useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { analyticsData } from "../data/analyticsData";
import type { MonthlyStat } from "../data/analyticsData";
import "./Analytics.css";
import { UsageChart, CostChart, OutcomeChart } from "../components/charts/AnalyticsCharts";

type Ctx = { tenant: string };
type Range = 3 | 6;

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const num = new Intl.NumberFormat("en-IN");

const monthLabel = (m: string) =>
  new Date(`${m}-01`).toLocaleString("en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const successRate = (s: MonthlyStat) =>
  s.transactions === 0
    ? 0
    : ((s.transactions - s.failed - s.rolledBack) / s.transactions) * 100;

const pctChange = (current: number, previous: number) =>
  previous === 0 ? 0 : ((current - previous) / previous) * 100;

function Change({ value }: { value: number }) {
  const up = value >= 0;
  return (
    <span className={`an-change ${up ? "an-up" : "an-down"}`}>
      {up ? "▲" : "▼"} {Math.abs(value).toFixed(1)}% vs last month
    </span>
  );
}

export default function Analytics() {
  const { tenant } = useOutletContext<Ctx>();
  const [range, setRange] = useState<Range>(6);

  const all = useMemo(
    () =>
      [...(analyticsData[tenant] ?? [])].sort((a, b) =>
        a.month.localeCompare(b.month)
      ),
    [tenant]
  );

  const rows = all.slice(-range);
  const latest = all[all.length - 1];
  const previous = all[all.length - 2];

  const totalCalls = rows.reduce((sum, r) => sum + r.apiCalls, 0);
  const totalCost = rows.reduce((sum, r) => sum + r.cost, 0);
  const totalTxns = rows.reduce((sum, r) => sum + r.transactions, 0);
  const totalBad = rows.reduce((sum, r) => sum + r.failed + r.rolledBack, 0);
  const overallRate =
    totalTxns === 0 ? 0 : ((totalTxns - totalBad) / totalTxns) * 100;

  return (
    <div>
      <div className="an-head">
        <div>
          <h1 className="an-title">Analytics</h1>
          <p className="an-sub">
            Usage and cost analytics for <strong>{tenant}</strong>
          </p>
        </div>
        <select
          value={range}
          onChange={(e) => setRange(Number(e.target.value) as Range)}
          aria-label="Select time range"
        >
          <option value={3}>Last 3 months</option>
          <option value={6}>Last 6 months</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <div className="an-panel an-empty">No analytics data available.</div>
      ) : (
        <>
          <section className="an-cards">
            <div className="an-card">
              <span className="an-card-label">Total API Calls</span>
              <span className="an-card-value">{num.format(totalCalls)}</span>
              {latest && previous && (
                <Change value={pctChange(latest.apiCalls, previous.apiCalls)} />
              )}
            </div>
            <div className="an-card">
              <span className="an-card-label">Total Cost</span>
              <span className="an-card-value">{money.format(totalCost)}</span>
              {latest && previous && (
                <Change value={pctChange(latest.cost, previous.cost)} />
              )}
            </div>
            <div className="an-card">
              <span className="an-card-label">Transactions</span>
              <span className="an-card-value">{num.format(totalTxns)}</span>
              {latest && previous && (
                <Change
                  value={pctChange(latest.transactions, previous.transactions)}
                />
              )}
            </div>
            <div className="an-card">
              <span className="an-card-label">Success Rate</span>
              <span className="an-card-value">{overallRate.toFixed(1)}%</span>
              <span className="an-note">
                {num.format(totalBad)} failed or rolled back
              </span>
            </div>
          </section>

          <section className="an-charts">
            <div className="an-panel">
              <h2>API usage trend</h2>
              <UsageChart rows={rows} />
            </div>
            <div className="an-panel">
              <h2>Expenditure trend</h2>
              <CostChart rows={rows} />
            </div>
          </section>

          <section className="an-panel an-block">
            <h2>Transaction outcomes (historical)</h2>
            <OutcomeChart rows={rows} />
          </section>

          <section className="an-panel">
            <h2>Historical summary</h2>
            <div className="an-table-wrap">
              <table className="an-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th className="num">API Calls</th>
                    <th className="num">Cost</th>
                    <th className="num">Transactions</th>
                    <th className="num">Failed</th>
                    <th className="num">Rolled Back</th>
                    <th className="num">Success Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {[...rows].reverse().map((r) => (
                    <tr key={r.month}>
                      <td>{monthLabel(r.month)}</td>
                      <td className="num">{num.format(r.apiCalls)}</td>
                      <td className="num">{money.format(r.cost)}</td>
                      <td className="num">{num.format(r.transactions)}</td>
                      <td className="num">{r.failed}</td>
                      <td className="num">{r.rolledBack}</td>
                      <td className="num">{successRate(r).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}