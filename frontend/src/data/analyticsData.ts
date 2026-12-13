export type MonthlyStat = {
  month: string;
  currency: string;
  invoiceCount: number;
  invoiceAmount: number;
  ledgerCount: number;
  debit: number;
  credit: number;
};

// Dashboard legacy compatibility: no fake analytics data.
export const analyticsData: Record<string, MonthlyStat[]> = {};