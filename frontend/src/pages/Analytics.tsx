import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { getToken } from "../services/authApi";
import type { MonthlyStat } from "../data/analyticsData";
import {
  InvoiceCountChart,
  InvoiceAmountChart,
  LedgerFlowChart,
} from "../components/charts/AnalyticsCharts";
import "./Analytics.css";

type Ctx = {
  tenant: string;
};

type Range = 3 | 6;

type MetricsResponse = {
  success: boolean;
  data: {
    invoiceHistory: {
      currency: string;
      period: string;
      count: number;
      amount: string | number;
    }[];
    ledgerHistory: {
      currency: string;
      period: string;
      count: number;
      debit: string | number;
      credit: string | number;
    }[];
  };
};

const monthLabel = (month: string) =>
  new Date(`${month}-01`).toLocaleString("en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const numberFormat = new Intl.NumberFormat("en-IN");

const formatMoney = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${numberFormat.format(amount)}`;
  }
};

const getDateString = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function Analytics() {
  const { tenant } = useOutletContext<Ctx>();

  const [allRows, setAllRows] = useState<MonthlyStat[]>([]);
  const [range, setRange] = useState<Range>(6);
  const [selectedCurrency, setSelectedCurrency] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadAnalytics() {
      setLoading(true);
      setError("");

      const apiUrl = import.meta.env.VITE_API_URL as string | undefined;
      const token = getToken();

      if (!apiUrl) {
        setError("API URL is missing. Check your frontend .env.local file.");
        setLoading(false);
        return;
      }

      if (!token) {
        setError("No login token found. Please sign in again.");
        setLoading(false);
        return;
      }

      const today = new Date();
      const start = new Date(
        today.getFullYear(),
        today.getMonth() - 5,
        1
      );

      const params = new URLSearchParams({
        startDate: getDateString(start),
        endDate: getDateString(today),
        granularity: "month",
      });

      try {
        const response = await fetch(
          `${apiUrl}/billing/metrics?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              "ngrok-skip-browser-warning": "true",
            },
            signal: controller.signal,
          }
        );

        if (response.status === 401) {
          throw new Error("Session expired. Please sign in again.");
        }

        if (!response.ok) {
          throw new Error(`Analytics API failed (${response.status}).`);
        }

        const result = (await response.json()) as MetricsResponse;

        if (!result.success) {
          throw new Error("Unable to load analytics data.");
        }

        const combined = new Map<string, MonthlyStat>();

        for (const item of result.data.invoiceHistory ?? []) {
          const key = `${item.period}:${item.currency}`;

          combined.set(key, {
            month: item.period,
            currency: item.currency,
            invoiceCount: Number(item.count) || 0,
            invoiceAmount: Number(item.amount) || 0,
            ledgerCount: 0,
            debit: 0,
            credit: 0,
          });
        }

        for (const item of result.data.ledgerHistory ?? []) {
          const key = `${item.period}:${item.currency}`;

          const existing = combined.get(key) ?? {
            month: item.period,
            currency: item.currency,
            invoiceCount: 0,
            invoiceAmount: 0,
            ledgerCount: 0,
            debit: 0,
            credit: 0,
          };

          combined.set(key, {
            ...existing,
            ledgerCount: Number(item.count) || 0,
            debit: Number(item.debit) || 0,
            credit: Number(item.credit) || 0,
          });
        }

        const rows = Array.from(combined.values()).sort((a, b) =>
          a.month.localeCompare(b.month)
        );

        setAllRows(rows);

        setSelectedCurrency((current) => {
          if (current && rows.some((row) => row.currency === current)) {
            return current;
          }
          return rows[0]?.currency ?? "";
        });
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadAnalytics();

    return () => controller.abort();
  }, []);

  const currencies = useMemo(
    () => [...new Set(allRows.map((row) => row.currency))].sort(),
    [allRows]
  );

  const rows = useMemo(
    () =>
      allRows
        .filter((row) => row.currency === selectedCurrency)
        .slice(-range),
    [allRows, selectedCurrency, range]
  );

  const totals = useMemo(
    () =>
      rows.reduce(
        (total, row) => ({
          invoices: total.invoices + row.invoiceCount,
          invoiceAmount: total.invoiceAmount + row.invoiceAmount,
          ledgerEntries: total.ledgerEntries + row.ledgerCount,
          debit: total.debit + row.debit,
          credit: total.credit + row.credit,
        }),
        {
          invoices: 0,
          invoiceAmount: 0,
          ledgerEntries: 0,
          debit: 0,
          credit: 0,
        }
      ),
    [rows]
  );

  return (
    <div className="analytics-page">
      <div className="an-head">
        <div>
          <h1 className="an-title">Analytics</h1>
          <p className="an-sub">
            Billing and ledger insights for {tenant}.
          </p>
        </div>

        <div>
          <select
            value={range}
            onChange={(event) =>
              setRange(Number(event.target.value) as Range)
            }
          >
            <option value={3}>Last 3 months</option>
            <option value={6}>Last 6 months</option>
          </select>

          {currencies.length > 0 && (
            <select
              value={selectedCurrency}
              onChange={(event) => setSelectedCurrency(event.target.value)}
            >
              {currencies.map((currency) => (
                <option key={currency} value={currency}>
                  {currency}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {loading ? (
        <p className="an-empty">Loading analytics...</p>
      ) : error ? (
        <p className="an-empty">{error}</p>
      ) : rows.length === 0 ? (
        <p className="an-empty">
          No analytics data available for this tenant yet.
        </p>
      ) : (
        <>
          <div className="an-cards">
            <div className="an-card">
              <p className="an-card-label">Total Invoices</p>
              <h2 className="an-card-value">
                {numberFormat.format(totals.invoices)}
              </h2>
            </div>

            <div className="an-card">
              <p className="an-card-label">Invoice Amount</p>
              <h2 className="an-card-value">
                {formatMoney(totals.invoiceAmount, selectedCurrency)}
              </h2>
            </div>

            <div className="an-card">
              <p className="an-card-label">Ledger Entries</p>
              <h2 className="an-card-value">
                {numberFormat.format(totals.ledgerEntries)}
              </h2>
            </div>

            <div className="an-card">
              <p className="an-card-label">Debit / Credit</p>
              <h2 className="an-card-value">
                {formatMoney(totals.debit, selectedCurrency)}
                {" / "}
                {formatMoney(totals.credit, selectedCurrency)}
              </h2>
            </div>
          </div>

          <div className="an-charts">
            <div className="an-panel">
              <h3>Invoice Count</h3>
              <div className="an-block">
                <InvoiceCountChart rows={rows} />
              </div>
            </div>

            <div className="an-panel">
              <h3>Invoice Amount</h3>
              <div className="an-block">
                <InvoiceAmountChart rows={rows} />
              </div>
            </div>

            <div className="an-panel">
              <h3>Ledger Debit & Credit</h3>
              <div className="an-block">
                <LedgerFlowChart rows={rows} />
              </div>
            </div>
          </div>

          <div className="an-panel">
            <h3>Monthly Summary</h3>

            <div className="an-table-wrap">
              <table className="an-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Invoices</th>
                    <th>Invoice Amount</th>
                    <th>Ledger Entries</th>
                    <th>Debit</th>
                    <th>Credit</th>
                  </tr>
                </thead>

                <tbody>
                  {rows.map((row) => (
                    <tr key={`${row.month}-${row.currency}`}>
                      <td>{monthLabel(row.month)}</td>
                      <td>{numberFormat.format(row.invoiceCount)}</td>
                      <td>
                        {formatMoney(row.invoiceAmount, row.currency)}
                      </td>
                      <td>{numberFormat.format(row.ledgerCount)}</td>
                      <td>{formatMoney(row.debit, row.currency)}</td>
                      <td>{formatMoney(row.credit, row.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}