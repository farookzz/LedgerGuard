import { useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { transactions } from "../data/transactionData";
import type { StepState, TxnStatus } from "../data/transactionData";
import "./Transactions.css";

type Ctx = { tenant: string };
type Filter = "All" | TxnStatus;

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const statusClass: Record<TxnStatus, string> = {
  Success: "tx-success",
  Failed: "tx-failed",
  "Rolled Back": "tx-rolledback",
};

const stepIcon: Record<StepState, string> = {
  done: "✓",
  failed: "✕",
  undone: "↩",
  skipped: "–",
};

export default function Transactions() {
  const { tenant } = useOutletContext<Ctx>();
  const [filter, setFilter] = useState<Filter>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      transactions
        .filter((t) => t.tenant === tenant)
          .sort(
           (a, b) =>
            b.date.localeCompare(a.date) ||
            b.id.localeCompare(a.id, undefined, { numeric: true })
           ),
        [tenant]
  );

  const count = (s: TxnStatus) => rows.filter((r) => r.status === s).length;
  const visible = rows.filter((r) => filter === "All" || r.status === filter);
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  return (
    <div>
      <h1 className="tx-title">Transactions</h1>
      <p className="tx-sub">
        Showing transactions for <strong>{tenant}</strong>
      </p>

      <section className="tx-cards">
        <div className="tx-card">
          <span className="tx-card-label">Successful</span>
          <span className="tx-card-value">{count("Success")}</span>
        </div>
        <div className="tx-card">
          <span className="tx-card-label">Failed</span>
          <span className="tx-card-value">{count("Failed")}</span>
        </div>
        <div className="tx-card">
          <span className="tx-card-label">Rolled Back</span>
          <span className="tx-card-value">{count("Rolled Back")}</span>
        </div>
      </section>

      <section className="tx-panel">
        <div className="tx-filters">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as Filter)}
            aria-label="Filter by status"
          >
            <option value="All">All statuses</option>
            <option value="Success">Success</option>
            <option value="Failed">Failed</option>
            <option value="Rolled Back">Rolled Back</option>
          </select>
        </div>

        <div className="tx-table-wrap">
          <table className="tx-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Txn ID</th>
                <th>Request ID</th>
                <th>Description</th>
                <th className="num">Amount</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="tx-empty">
                    No transactions found.
                  </td>
                </tr>
              ) : (
                visible.map((r) => (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    <td>{r.id}</td>
                    <td>{r.requestId}</td>
                    <td>{r.description}</td>
                    <td className="num">{money.format(r.amount)}</td>
                    <td>
                      <span className={`tx-badge ${statusClass[r.status]}`}>
                        {r.status}
                      </span>
                    </td>
                    <td>
                      <button
                        className="tx-view"
                        onClick={() =>
                          setSelectedId(selected?.id === r.id ? null : r.id)
                        }
                      >
                        {selected?.id === r.id ? "Hide" : "View"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selected && (
        <section className="tx-panel tx-detail">
          <h2>
            Transaction {selected.id}
            <span className={`tx-badge ${statusClass[selected.status]}`}>
              {selected.status}
            </span>
          </h2>

          <div className={`tx-banner ${statusClass[selected.status]}`}>
            {selected.message}
          </div>

          <ol className="tx-steps">
            {selected.steps.map((s) => (
              <li key={s.label} className={`tx-step tx-step-${s.state}`}>
                <span className="tx-step-icon">{stepIcon[s.state]}</span>
                <span>{s.label}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}