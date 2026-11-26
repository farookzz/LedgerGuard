export type MonthlyStat = {
  month: string; // format: YYYY-MM
  apiCalls: number;
  cost: number;
  transactions: number;
  failed: number;
  rolledBack: number;
};

const m = (
  month: string,
  apiCalls: number,
  cost: number,
  transactions: number,
  failed: number,
  rolledBack: number
): MonthlyStat => ({ month, apiCalls, cost, transactions, failed, rolledBack });

export const analyticsData: Record<string, MonthlyStat[]> = {
  "Acme Corp": [
    m("2026-06", 62000, 18200, 210, 6, 2),
    m("2026-07", 68500, 19800, 228, 5, 3),
    m("2026-08", 71200, 20500, 240, 8, 2),
    m("2026-09", 75800, 22100, 255, 7, 4),
    m("2026-10", 82300, 24600, 270, 9, 3),
    m("2026-11", 86420, 25800, 285, 6, 2),
  ],
  "Globex Ltd": [
    m("2026-06", 21000, 6200, 80, 3, 1),
    m("2026-07", 23400, 6900, 86, 2, 1),
    m("2026-08", 22800, 6700, 84, 4, 0),
    m("2026-09", 25100, 7300, 92, 3, 2),
    m("2026-10", 26900, 7900, 98, 2, 1),
    m("2026-11", 28200, 8300, 101, 3, 1),
  ],
  Initech: [
    m("2026-06", 120000, 41000, 330, 5, 1),
    m("2026-07", 128500, 43500, 345, 6, 2),
    m("2026-08", 134000, 45200, 358, 4, 1),
    m("2026-09", 141200, 47900, 372, 7, 2),
    m("2026-10", 150800, 51000, 390, 5, 3),
    m("2026-11", 158600, 53800, 405, 6, 2),
  ],
};