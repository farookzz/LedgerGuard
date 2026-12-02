
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const crypto = require("crypto");
const path = require("path");

require("dotenv").config({
    path: path.resolve(__dirname, "../../Database/.env")
});

const invoiceSchema = require("../../Database/models/Invoice");
const ledgerEntrySchema = require("../../Database/models/LedgerEntry");

const {
    getBillingMetrics
} = require("../src/services/billingMetricsService");

const RUN_INTEGRATION =
    process.env.RUN_MONGODB_INTEGRATION === "true";

const TEST_DB_NAME = "ledgerguard_billing_metrics_test";

test("Billing metrics MongoDB integration tests", {
    skip: !RUN_INTEGRATION
}, async (t) => {
    const uri = process.env.MONGODB_URI;

    assert.ok(uri, "MONGODB_URI is required");

    const connection = await mongoose.createConnection(uri, {
        dbName: TEST_DB_NAME,
        serverSelectionTimeoutMS: 15000
    }).asPromise();

    const Invoice = connection.model("Invoice", invoiceSchema);
    const LedgerEntry = connection.model(
        "LedgerEntry",
        ledgerEntrySchema
    );

    const tenantA = `metrics-a-${crypto.randomUUID()}`;
    const tenantB = `metrics-b-${crypto.randomUUID()}`;

    const date = (day) =>
        new Date(`2026-11-${day}T12:00:00.000Z`);

    try {
        assert.equal(connection.name, TEST_DB_NAME);

        await Invoice.init();
        await LedgerEntry.init();

        await Invoice.insertMany([
            {
                invoiceId: `inv-a-25-${crypto.randomUUID()}`,
                tenantId: tenantA,
                customerName: "Customer A",
                amount: 100,
                currency: "INR",
                status: "paid",
                dueDate: date("30"),
                createdAt: date("25")
            },
            {
                invoiceId: `inv-a-26-${crypto.randomUUID()}`,
                tenantId: tenantA,
                customerName: "Customer A",
                amount: 200,
                currency: "INR",
                status: "paid",
                dueDate: date("30"),
                createdAt: date("26")
            },
            {
                invoiceId: `inv-a-27-${crypto.randomUUID()}`,
                tenantId: tenantA,
                customerName: "Customer A",
                amount: 300,
                currency: "INR",
                status: "pending",
                dueDate: date("30"),
                createdAt: date("27")
            },
            {
                invoiceId: `inv-b-26-${crypto.randomUUID()}`,
                tenantId: tenantB,
                customerName: "Customer B",
                amount: 999,
                currency: "INR",
                status: "paid",
                dueDate: date("30"),
                createdAt: date("26")
            }
        ]);

        await LedgerEntry.insertMany([
            {
                entryId: `led-a-25-${crypto.randomUUID()}`,
                tenantId: tenantA,
                entryType: "debit",
                amount: "50",
                currency: "INR",
                status: "completed",
                createdAt: date("25")
            },
            {
                entryId: `led-a-26-${crypto.randomUUID()}`,
                tenantId: tenantA,
                entryType: "credit",
                amount: "75",
                currency: "INR",
                status: "completed",
                createdAt: date("26")
            },
            {
                entryId: `led-a-27-${crypto.randomUUID()}`,
                tenantId: tenantA,
                entryType: "debit",
                amount: "25",
                currency: "INR",
                status: "completed",
                createdAt: date("27")
            },
            {
                entryId: `led-b-26-${crypto.randomUUID()}`,
                tenantId: tenantB,
                entryType: "credit",
                amount: "999",
                currency: "INR",
                status: "completed",
                createdAt: date("26")
            }
        ]);

        await t.test(
            "aggregates invoice and ledger summaries for one tenant",
            async () => {
                const result = await getBillingMetrics({
                    Invoice,
                    LedgerEntry,
                    tenantId: tenantA
                });

                assert.equal(result.invoices.length, 2);

                const paidInvoice = result.invoices.find(
                    (item) => item.status === "paid"
                );

                assert.equal(paidInvoice.count, 2);
                assert.equal(paidInvoice.amount, "300");

                const debit = result.ledger.find(
                    (item) => item.entryType === "debit"
                );

                const credit = result.ledger.find(
                    (item) => item.entryType === "credit"
                );

                assert.equal(debit.count, 2);
                assert.equal(debit.amount, "75");
                assert.equal(credit.count, 1);
                assert.equal(credit.amount, "75");

                assert.equal(result.tenantId, tenantA);
            }
        );

        await t.test(
            "returns daily and monthly historical metrics",
            async () => {
                const daily = await getBillingMetrics({
                    Invoice,
                    LedgerEntry,
                    tenantId: tenantA,
                    granularity: "day"
                });

                assert.equal(daily.invoiceHistory.length, 3);
                assert.equal(daily.ledgerHistory.length, 3);

                assert.deepEqual(
                    daily.invoiceHistory.map((item) => item.period),
                    ["2026-11-25", "2026-11-26", "2026-11-27"]
                );

                const monthly = await getBillingMetrics({
                    Invoice,
                    LedgerEntry,
                    tenantId: tenantA,
                    granularity: "month"
                });

                assert.equal(monthly.invoiceHistory.length, 1);
                assert.equal(monthly.ledgerHistory.length, 1);
                assert.equal(
                    monthly.invoiceHistory[0].period,
                    "2026-11"
                );
                assert.equal(
                    monthly.ledgerHistory[0].period,
                    "2026-11"
                );
            }
        );

        await t.test(
            "applies inclusive date-only filters to invoices and ledger",
            async () => {
                const result = await getBillingMetrics({
                    Invoice,
                    LedgerEntry,
                    tenantId: tenantA,
                    startDate: "2026-11-26",
                    endDate: "2026-11-26"
                });

                assert.equal(result.invoices.length, 1);
                assert.equal(result.invoices[0].count, 1);
                assert.equal(result.invoices[0].amount, "200");

                assert.equal(result.ledger.length, 1);
                assert.equal(result.ledger[0].entryType, "credit");
                assert.equal(result.ledger[0].count, 1);
                assert.equal(result.ledger[0].amount, "75");

                assert.equal(result.invoiceHistory.length, 1);
                assert.equal(result.ledgerHistory.length, 1);
                assert.equal(
                    result.invoiceHistory[0].period,
                    "2026-11-26"
                );
            }
        );

        console.log("Billing metrics MongoDB integration tests completed");
    } finally {
        await Invoice.deleteMany({
            tenantId: { $in: [tenantA, tenantB] }
        });

        await LedgerEntry.deleteMany({
            tenantId: { $in: [tenantA, tenantB] }
        });

        await connection.close();
    }
});
