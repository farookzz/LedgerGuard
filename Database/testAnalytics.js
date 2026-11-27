const assert = require("node:assert/strict");
const { connectDB, mongoose } = require("./config/database");
const { getTenantDatabase } = require("./config/tenantDatabase");

const {
    getInvoiceAnalytics,
    getLedgerAnalytics,
    getTenantAnalytics
} = require("./utils/analytics");

const runTests = async () => {
    let models;
    const testId = `ANALYTICS_TEST_${Date.now()}`;

    try {
        await connectDB();

        const tenantId = "LG_LOGIN_TEST";
        const tenantData = await getTenantDatabase(tenantId);
        models = tenantData.models;

        await models.Invoice.create([
            {
                invoiceId: `${testId}_INV_1`,
                tenantId,
                customerName: "Analytics Test Customer",
                amount: 1000,
                currency: "INR",
                status: "paid",
                dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
            },
            {
                invoiceId: `${testId}_INV_2`,
                tenantId,
                customerName: "Analytics Test Customer",
                amount: 2000,
                currency: "INR",
                status: "pending",
                dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
            }
        ]);

        await models.LedgerEntry.create([
            {
                entryId: `${testId}_LED_1`,
                tenantId,
                invoiceId: `${testId}_INV_1`,
                entryType: "debit",
                amount: mongoose.Types.Decimal128.fromString("1000"),
                currency: "INR",
                description: "Analytics test debit",
                status: "completed"
            },
            {
                entryId: `${testId}_LED_2`,
                tenantId,
                invoiceId: `${testId}_INV_2`,
                entryType: "credit",
                amount: mongoose.Types.Decimal128.fromString("2000"),
                currency: "INR",
                description: "Analytics test credit",
                status: "pending"
            }
        ]);

        console.log("\nInvoice Analytics");
        const invoiceAnalytics = await getInvoiceAnalytics(tenantId);
        console.log(JSON.stringify(invoiceAnalytics, null, 2));

        const invoiceSummary = invoiceAnalytics.summary.find(
            item => item._id === "INR"
        );

        assert.ok(invoiceSummary, "INR invoice summary should exist");
        assert.equal(invoiceSummary.totalInvoices, 2);
        assert.equal(invoiceSummary.totalAmount, 3000);

        const paidInvoices = invoiceAnalytics.statusBreakdown.find(
            item => item._id === "paid"
        );

        const pendingInvoices = invoiceAnalytics.statusBreakdown.find(
            item => item._id === "pending"
        );

        assert.equal(paidInvoices?.count, 1);
        assert.equal(pendingInvoices?.count, 1);

        const monthlyTrend = invoiceAnalytics.monthlyTrend.find(
            item => item._id.currency === "INR"
        );

        assert.ok(monthlyTrend, "INR monthly trend should exist");
        assert.equal(monthlyTrend.count, 2);
        assert.equal(monthlyTrend.amount, 3000);

        console.log("Invoice analytics assertions passed");

        console.log("\nLedger Analytics");
        const ledgerAnalytics = await getLedgerAnalytics(tenantId);
        console.log(JSON.stringify(ledgerAnalytics, null, 2));

        const ledgerSummary = ledgerAnalytics.summary.find(
            item => item._id === "INR"
        );

        assert.ok(ledgerSummary, "INR ledger summary should exist");
        assert.equal(ledgerSummary.totalEntries, 2);
        assert.equal(ledgerSummary.totalAmount.toString(), "3000");

        const debitEntry = ledgerAnalytics.typeBreakdown.find(
            item => item._id.type === "debit" &&
                item._id.currency === "INR"
        );

        const creditEntry = ledgerAnalytics.typeBreakdown.find(
            item => item._id.type === "credit" &&
                item._id.currency === "INR"
        );

        assert.equal(debitEntry?.count, 1);
        assert.equal(debitEntry?.amount.toString(), "1000");
        assert.equal(creditEntry?.count, 1);
        assert.equal(creditEntry?.amount.toString(), "2000");

        const completedEntries = ledgerAnalytics.statusBreakdown.find(
            item => item._id === "completed"
        );

        const pendingEntries = ledgerAnalytics.statusBreakdown.find(
            item => item._id === "pending"
        );

        assert.equal(completedEntries?.count, 1);
        assert.equal(pendingEntries?.count, 1);

        console.log("Ledger analytics assertions passed");

        console.log("\nTenant Analytics");
        const tenantAnalytics = await getTenantAnalytics();
        console.log(JSON.stringify(tenantAnalytics, null, 2));

        console.log("\nAll analytics tests passed");
    } catch (error) {
        console.error("Analytics tests failed:", error.message);
        process.exitCode = 1;
    } finally {
        try {
            if (models) {
                await models.Invoice.deleteMany({
                    invoiceId: { $regex: `^${testId}_` }
                });

                await models.LedgerEntry.deleteMany({
                    entryId: { $regex: `^${testId}_` }
                });

                console.log("\nTemporary analytics test records cleaned up");
            }
        } catch (cleanupError) {
            console.error("Analytics cleanup failed:", cleanupError.message);
            process.exitCode = 1;
        } finally {
            try {
                await mongoose.disconnect();
                console.log("MongoDB disconnected");
            } catch (disconnectError) {
                console.error("MongoDB disconnect failed:", disconnectError.message);
                process.exitCode = 1;
            }
        }
    }
};

runTests();
