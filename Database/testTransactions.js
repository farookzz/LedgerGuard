const assert = require("assert");
const { connectDB, mongoose } = require("./config/database");
const { getTenantDatabase } = require("./config/tenantDatabase");
const { executeTransaction } = require("./utils/transaction");

const tenantId = "LG_LOGIN_TEST";
const testId = `LG20_${Date.now()}`;

const invoiceId = `${testId}_SUCCESS`;
const ledgerEntryId = `${testId}_LEDGER`;
const rollbackInvoiceId = `${testId}_ROLLBACK`;
const rollbackLedgerId = `${testId}_ROLLBACK_LEDGER`;

const runTests = async () => {
    let models;

    try {
        await connectDB();

        const tenantDatabase = await getTenantDatabase(tenantId);
        models = tenantDatabase.models;

        await executeTransaction(tenantId, async ({ session, models }) => {
            await models.Invoice.create([{
                invoiceId,
                tenantId,
                customerName: "LG20 Transaction Test",
                amount: 1000,
                dueDate: new Date()
            }], { session });

            await models.LedgerEntry.create([{
                entryId: ledgerEntryId,
                tenantId,
                invoiceId,
                entryType: "debit",
                amount: mongoose.Types.Decimal128.fromString("1000"),
                description: "LG20 successful transaction test"
            }], { session });
        });

        const savedInvoice = await models.Invoice.findOne({ invoiceId });
        const savedLedger = await models.LedgerEntry.findOne({
            entryId: ledgerEntryId
        });

        assert.ok(savedInvoice, "Invoice should be saved");
        assert.ok(savedLedger, "Ledger entry should be saved");

        console.log("Successful transaction test passed");

        let transactionError;

        try {
            await executeTransaction(tenantId, async ({ session, models }) => {
                await models.Invoice.create([{
                    invoiceId: rollbackInvoiceId,
                    tenantId,
                    customerName: "LG20 Rollback Test",
                    amount: 500,
                    dueDate: new Date()
                }], { session });

                const ledgerData = {
                    entryId: rollbackLedgerId,
                    tenantId,
                    invoiceId: rollbackInvoiceId,
                    entryType: "credit",
                    amount: mongoose.Types.Decimal128.fromString("500"),
                    description: "LG20 rollback test"
                };

                await models.LedgerEntry.create([ledgerData], { session });
                await models.LedgerEntry.create([ledgerData], { session });
            });
        } catch (error) {
            transactionError = error;
        }

        assert.strictEqual(
            transactionError?.code,
            11000,
            "Expected a duplicate-key error"
        );

        const rolledBackInvoice = await models.Invoice.findOne({
            invoiceId: rollbackInvoiceId
        });

        const rolledBackLedger = await models.LedgerEntry.findOne({
            entryId: rollbackLedgerId
        });

        assert.strictEqual(rolledBackInvoice, null);
        assert.strictEqual(rolledBackLedger, null);

        console.log("Transaction rollback test passed");
        console.log("All MongoDB transaction tests passed");
    } finally {
    try {
        if (models) {
            await models.Invoice.deleteMany({
                invoiceId: { $in: [invoiceId, rollbackInvoiceId] }
            });

            await models.LedgerEntry.deleteMany({
                entryId: { $in: [ledgerEntryId, rollbackLedgerId] }
            });
        }
    } finally {
        await mongoose.disconnect();
    }
}
};

runTests().catch(error => {
    console.error("Transaction tests failed:", error.message);
    process.exitCode = 1;
});
