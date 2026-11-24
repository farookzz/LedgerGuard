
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
        console.log(JSON.stringify(await getInvoiceAnalytics(tenantId), null, 2));

        console.log("\nLedger Analytics");
        console.log(JSON.stringify(await getLedgerAnalytics(tenantId), null, 2));

        console.log("\nTenant Analytics");
        console.log(JSON.stringify(await getTenantAnalytics(), null, 2));

        console.log("\nAll analytics tests completed");
    } catch (error) {
        console.error("Analytics tests failed:", error.message);
        process.exitCode = 1;
    } finally {
        if (models) {
            await models.Invoice.deleteMany({
                invoiceId: { $regex: `^${testId}_` }
            });

            await models.LedgerEntry.deleteMany({
                entryId: { $regex: `^${testId}_` }
            });

            console.log("\nTemporary analytics test records cleaned up");
        }

        await mongoose.disconnect();
    }
};

runTests();
