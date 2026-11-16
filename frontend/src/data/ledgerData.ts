export type LedgerType = "Charge" | "Payment";
export type LedgerStatus = "Completed" | "Pending" | "Failed";

export type LedgerEntry = {
  id: string;
  tenant: string;
  date: string;
  description: string;
  type: LedgerType;
  amount: number;
  status: LedgerStatus;
};

export const ledgerEntries: LedgerEntry[] = [
  { id: "L-1001", tenant: "Acme Corp", date: "2026-10-01", description: "Monthly subscription - Pro plan", type: "Charge", amount: 25000, status: "Completed" },
  { id: "L-1002", tenant: "Acme Corp", date: "2026-10-05", description: "Payment received (UPI)", type: "Payment", amount: 25000, status: "Completed" },
  { id: "L-1003", tenant: "Acme Corp", date: "2026-10-15", description: "API usage overage", type: "Charge", amount: 4500, status: "Completed" },
  { id: "L-1004", tenant: "Acme Corp", date: "2026-11-01", description: "Monthly subscription - Pro plan", type: "Charge", amount: 25000, status: "Pending" },
  { id: "L-1005", tenant: "Acme Corp", date: "2026-11-03", description: "Payment attempt (card)", type: "Payment", amount: 10000, status: "Failed" },
  { id: "L-2001", tenant: "Globex Ltd", date: "2026-10-02", description: "Monthly subscription - Starter plan", type: "Charge", amount: 8000, status: "Completed" },
  { id: "L-2002", tenant: "Globex Ltd", date: "2026-10-10", description: "Payment received (NetBanking)", type: "Payment", amount: 5000, status: "Completed" },
  { id: "L-2003", tenant: "Globex Ltd", date: "2026-11-02", description: "Monthly subscription - Starter plan", type: "Charge", amount: 8000, status: "Pending" },
  { id: "L-3001", tenant: "Initech", date: "2026-10-03", description: "Monthly subscription - Enterprise plan", type: "Charge", amount: 60000, status: "Completed" },
  { id: "L-3002", tenant: "Initech", date: "2026-10-20", description: "Payment received (Bank transfer)", type: "Payment", amount: 60000, status: "Completed" },
  { id: "L-3003", tenant: "Initech", date: "2026-11-04", description: "Extra storage add-on", type: "Charge", amount: 3200, status: "Completed" },
];