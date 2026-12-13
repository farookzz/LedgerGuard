import { useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { ledgerEntries } from "../data/ledgerData";
import type { LedgerStatus } from "../data/ledgerData";
import "./Billing.css";

type Ctx = { tenant: string };
type StatusFilter = "All" | LedgerStatus;

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export default function Billing() {
  const { tenant } = useOutletContext<Ctx>();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("All");

  // Tenant entries with running balance (only Completed entries count)
  const rows = useMemo(() => {
    const entries = ledgerEntries
      .filter((e) => e.tenant === tenant)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.id.localeCompare(b.id, undefined, { numeric: true })
      );

    return entries.reduce(
      (result, entry) => {
        const previousBalance =
          result.length > 0 ? result[result.length - 1].balance : 0;

        const balance =
          entry.status === "Completed"
            ? previousBalance +
              (entry.type === "Charge" ? entry.amount : -entry.amount)
            : previousBalance;

        result.push({ ...entry, balance });
        return result;
      },
      [] as Array<(typeof entries)[number] & { balance: number }>
    );
  }, [tenant]);

  const totalCharged = rows
    .filter((r) => r.type === "Charge" && r.status === "Completed")
    .reduce((sum, r) => sum + r.amount, 0);

  const totalPaid = rows
    .filter((r) => r.type === "Payment" && r.status === "Completed")
    .reduce((sum, r) => sum + r.amount, 0);

  const outstanding = rows.length > 0 ? rows[rows.length - 1].balance : 0;
  const pendingCount = rows.filter((r) => r.status === "Pending").length;

  const visible = rows
    .filter((r) => status === "All" || r.status === status)
    .filter((r) => {
      const q = search.trim().toLowerCase();
      return (
        q === "" ||
        r.id.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
      );
    })
    .reverse();

  return (
    <div>
      <h1 className="bl-title">Billing Ledger</h1>
      <p className="bl-sub">
        Showing ledger for <strong>{tenant}</strong>
      </p>

      <section className="bl-cards">
        <div className="bl-card">
          <span className="bl-card-label">Total Charged</span>
          <span className="bl-card-value">{money.format(totalCharged)}</span>
        </div>

        <div className="bl-card">
          <span className="bl-card-label">Total Paid</span>
          <span className="bl-card-value">{money.format(totalPaid)}</span>
        </div>

        <div className="bl-card">
          <span className="bl-card-label">Outstanding</span>
          <span className="bl-card-value">{money.format(outstanding)}</span>
        </div>

        <div className="bl-card">
          <span className="bl-card-label">Pending Entries</span>
          <span className="bl-card-value">{pendingCount}</span>
        </div>
      </section>

      <section className="bl-panel">
        <div className="bl-filters">
          <input
            type="text"
            placeholder="Search by ID or description"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search ledger"
          />

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as StatusFilter)}
            aria-label="Filter by status"
          >
            <option value="All">All statuses</option>
            <option value="Completed">Completed</option>
            <option value="Pending">Pending</option>
            <option value="Failed">Failed</option>
          </select>
        </div>

        <div className="bl-table-wrap">
          <table className="bl-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Entry ID</th>
                <th>Description</th>
                <th className="num">Debit</th>
                <th className="num">Credit</th>
                <th className="num">Balance</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="bl-empty">
                    No ledger entries found.
                  </td>
                </tr>
              ) : (
                visible.map((r) => (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    <td>{r.id}</td>
                    <td>{r.description}</td>
                    <td className="num">
                      {r.type === "Charge" ? money.format(r.amount) : "-"}
                    </td>
                    <td className="num">
                      {r.type === "Payment" ? money.format(r.amount) : "-"}
                    </td>
                    <td className="num">{money.format(r.balance)}</td>
                    <td>
                      <span className={`bl-badge bl-${r.status.toLowerCase()}`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}