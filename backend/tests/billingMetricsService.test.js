
const test = require("node:test");
const assert = require("node:assert/strict");

const {
    getBillingMetrics
} = require("../src/services/billingMetricsService");

const createMockModel = (results) => {
    const calls = [];

    return {
        calls,
        aggregate: async (pipeline) => {
            calls.push(pipeline);
            return results[calls.length - 1] || [];
        }
    };
};

const createModels = () => {
    const Invoice = createMockModel([
        [
            {
                _id: { currency: "INR", status: "paid" },
                count: 2,
                amount: 1500
            }
        ],
        [
            {
                _id: { currency: "INR", period: "2026-11-25" },
                count: 2,
                amount: 1500
            }
        ]
    ]);

    const LedgerEntry = createMockModel([
        [
            {
                _id: {
                    currency: "INR",
                    entryType: "debit",
                    status: "completed"
                },
                count: 1,
                amount: 500
            }
        ],
        [
            {
                _id: { currency: "INR", period: "2026-11-25" },
                count: 2,
                debit: 500,
                credit: 1000
            }
        ]
    ]);

    return { Invoice, LedgerEntry };
};

test("returns billing summaries and historical metrics", async () => {
    const { Invoice, LedgerEntry } = createModels();

    const result = await getBillingMetrics({
        Invoice,
        LedgerEntry,
        tenantId: "tenant-1"
    });

    assert.equal(result.tenantId, "tenant-1");
    assert.equal(result.period.granularity, "day");

    assert.deepEqual(result.invoices, [
        {
            currency: "INR",
            status: "paid",
            count: 2,
            amount: "1500"
        }
    ]);

    assert.deepEqual(result.ledger, [
        {
            currency: "INR",
            entryType: "debit",
            status: "completed",
            count: 1,
            amount: "500"
        }
    ]);

    assert.deepEqual(result.invoiceHistory, [
        {
            currency: "INR",
            period: "2026-11-25",
            count: 2,
            amount: "1500"
        }
    ]);

    assert.deepEqual(result.ledgerHistory, [
        {
            currency: "INR",
            period: "2026-11-25",
            count: 2,
            debit: "500",
            credit: "1000"
        }
    ]);
});

test("trims tenant ID and filters by tenant", async () => {
    const { Invoice, LedgerEntry } = createModels();

    const result = await getBillingMetrics({
        Invoice,
        LedgerEntry,
        tenantId: " tenant-1 "
    });

    assert.equal(result.tenantId, "tenant-1");

    assert.deepEqual(
        Invoice.calls[0][0].$match,
        { tenantId: "tenant-1" }
    );
});

test("applies date filters to aggregation pipelines", async () => {
    const { Invoice, LedgerEntry } = createModels();

    await getBillingMetrics({
        Invoice,
        LedgerEntry,
        tenantId: "tenant-1",
        startDate: "2026-11-01",
        endDate: "2026-11-26"
    });

    const match = Invoice.calls[0][0].$match;

   assert.equal(
    match.createdAt.$lt.toISOString(),
    "2026-11-27T00:00:00.000Z"
);

    assert.equal(
        match.createdAt.$lt.toISOString(),
        "2026-11-27T00:00:00.000Z"
    );
});

test("supports monthly granularity", async () => {
    const { Invoice, LedgerEntry } = createModels();

    const result = await getBillingMetrics({
        Invoice,
        LedgerEntry,
        tenantId: "tenant-1",
        granularity: "month"
    });

    assert.equal(result.period.granularity, "month");

 const dateGroup =
    Invoice.calls[1][1].$group._id.period;
    assert.equal(dateGroup.$dateToString.format, "%Y-%m");
});

test("rejects missing tenant ID", async () => {
    const { Invoice, LedgerEntry } = createModels();

    await assert.rejects(
        getBillingMetrics({
            Invoice,
            LedgerEntry,
            tenantId: " "
        }),
        /A valid tenant ID is required/
    );
});

test("rejects invalid Invoice model", async () => {
    const { LedgerEntry } = createModels();

    await assert.rejects(
        getBillingMetrics({
            Invoice: {},
            LedgerEntry,
            tenantId: "tenant-1"
        }),
        /A valid Invoice model is required/
    );
});

test("rejects invalid LedgerEntry model", async () => {
    const { Invoice } = createModels();

    await assert.rejects(
        getBillingMetrics({
            Invoice,
            LedgerEntry: {},
            tenantId: "tenant-1"
        }),
        /A valid LedgerEntry model is required/
    );
});

test("rejects invalid start date", async () => {
    const { Invoice, LedgerEntry } = createModels();

    await assert.rejects(
        getBillingMetrics({
            Invoice,
            LedgerEntry,
            tenantId: "tenant-1",
            startDate: "invalid-date"
        }),
        /Invalid start date/
    );
});

test("rejects invalid end date", async () => {
    const { Invoice, LedgerEntry } = createModels();

    await assert.rejects(
        getBillingMetrics({
            Invoice,
            LedgerEntry,
            tenantId: "tenant-1",
            endDate: "invalid-date"
        }),
        /Invalid end date/
    );
});

test("rejects invalid calendar date for start date", async () => {
    const { Invoice, LedgerEntry } = createModels();

    await assert.rejects(
        getBillingMetrics({
            Invoice,
            LedgerEntry,
            tenantId: "tenant-1",
            startDate: "2026-02-31"
        }),
        /Invalid start date/
    );
});

test("rejects invalid calendar date for end date", async () => {
    const { Invoice, LedgerEntry } = createModels();

    await assert.rejects(
        getBillingMetrics({
            Invoice,
            LedgerEntry,
            tenantId: "tenant-1",
            endDate: "2026-02-31"
        }),
        /Invalid end date/
    );
});

test("accepts valid leap year date", async () => {
    const { Invoice, LedgerEntry } = createModels();

    await getBillingMetrics({
        Invoice,
        LedgerEntry,
        tenantId: "tenant-1",
        startDate: "2024-02-29"
    });

    assert.equal(
        Invoice.calls[0][0].$match.createdAt.$gte.toISOString(),
        "2024-02-29T00:00:00.000Z"
    );
});
test("rejects start date after end date", async () => {
    const { Invoice, LedgerEntry } = createModels();

    await assert.rejects(
        getBillingMetrics({
            Invoice,
            LedgerEntry,
            tenantId: "tenant-1",
            startDate: "2026-11-26",
            endDate: "2026-11-01"
        }),
        /Start date must be before end date/
    );
});

test("rejects unsupported granularity", async () => {
    const { Invoice, LedgerEntry } = createModels();

    await assert.rejects(
        getBillingMetrics({
            Invoice,
            LedgerEntry,
            tenantId: "tenant-1",
            granularity: "year"
        }),
        /Granularity must be day or month/
    );
});

test("formats missing aggregation amounts as zero", async () => {
    const Invoice = createMockModel([
        [{ _id: { currency: null, status: "paid" }, count: 1 }],
        [{ _id: { currency: null, period: "2026-11-25" }, count: 1 }]
    ]);

    const LedgerEntry = createMockModel([
        [{ _id: { currency: null, entryType: "credit", status: "completed" }, count: 1 }],
        [{ _id: { currency: null, period: "2026-11-25" }, count: 1 }]
    ]);

    const result = await getBillingMetrics({
        Invoice,
        LedgerEntry,
        tenantId: "tenant-1"
    });

    assert.equal(result.invoices[0].currency, "INR");
    assert.equal(result.invoices[0].amount, "0");
    assert.equal(result.ledger[0].amount, "0");
    assert.equal(result.invoiceHistory[0].amount, "0");
    assert.equal(result.ledgerHistory[0].debit, "0");
    assert.equal(result.ledgerHistory[0].credit, "0");

});
