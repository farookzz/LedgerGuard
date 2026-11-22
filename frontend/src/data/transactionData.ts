export type TxnStatus = "Success" | "Failed" | "Rolled Back";
export type StepState = "done" | "failed" | "undone" | "skipped";

export type TxnStep = { label: string; state: StepState };

export type Transaction = {
  id: string;
  requestId: string;
  tenant: string;
  date: string;
  description: string;
  amount: number;
  status: TxnStatus;
  message: string;
  steps: TxnStep[];
};

const step = (label: string, state: StepState): TxnStep => ({ label, state });

const successSteps = (): TxnStep[] => [
  step("Request received", "done"),
  step("Duplicate check passed", "done"),
  step("Lock acquired", "done"),
  step("Debit entry written", "done"),
  step("Credit entry written", "done"),
  step("Transaction committed", "done"),
];

const failedSteps = (): TxnStep[] => [
  step("Request received", "done"),
  step("Duplicate check passed", "done"),
  step("Lock acquired", "done"),
  step("Payment authorisation", "failed"),
  step("Debit entry written", "skipped"),
  step("Credit entry written", "skipped"),
  step("Transaction committed", "skipped"),
];

const rolledBackSteps = (): TxnStep[] => [
  step("Request received", "done"),
  step("Duplicate check passed", "done"),
  step("Lock acquired", "done"),
  step("Debit entry written", "undone"),
  step("Credit entry failed", "failed"),
  step("Rollback completed", "done"),
];

const okMsg = "Transaction completed. Ledger updated successfully.";
const failMsg = "Payment failed. Amount was not charged.";
const rbMsg =
  "Transaction failed midway. All changes were undone, so the ledger stays consistent.";

export const transactions: Transaction[] = [
  { id: "T-1001", requestId: "REQ-7f3a91", tenant: "Acme Corp", date: "2026-11-18", description: "Monthly subscription", amount: 25000, status: "Success", message: okMsg, steps: successSteps() },
  { id: "T-1002", requestId: "REQ-2b8c44", tenant: "Acme Corp", date: "2026-11-19", description: "Card payment", amount: 10000, status: "Failed", message: failMsg, steps: failedSteps() },
  { id: "T-1003", requestId: "REQ-9d1e07", tenant: "Acme Corp", date: "2026-11-19", description: "API usage overage", amount: 4500, status: "Rolled Back", message: rbMsg, steps: rolledBackSteps() },
  { id: "T-2001", requestId: "REQ-5a6f13", tenant: "Globex Ltd", date: "2026-11-17", description: "Monthly subscription", amount: 8000, status: "Success", message: okMsg, steps: successSteps() },
  { id: "T-2002", requestId: "REQ-c40b82", tenant: "Globex Ltd", date: "2026-11-18", description: "NetBanking payment", amount: 5000, status: "Rolled Back", message: rbMsg, steps: rolledBackSteps() },
  { id: "T-3001", requestId: "REQ-e71d56", tenant: "Initech", date: "2026-11-16", description: "Enterprise plan", amount: 60000, status: "Success", message: okMsg, steps: successSteps() },
  { id: "T-3002", requestId: "REQ-18af3c", tenant: "Initech", date: "2026-11-19", description: "Extra storage add-on", amount: 3200, status: "Failed", message: failMsg, steps: failedSteps() },
];