
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const crypto = require("crypto");
const path = require("path");

require("dotenv").config({
    path: path.resolve(__dirname, "../../Database/.env")
});

const ledgerEntrySchema = require("../../Database/models/LedgerEntry");

const {
    createLedgerEntry,
    getTenantLedgerEntries
} = require("../src/services/billingLedgerService");

const RUN_INTEGRATION =
    process.env.RUN_MONGODB_INTEGRATION === "true";

const TEST_DB_NAME = "ledgerguard_billing_test";

test("Billing ledger MongoDB integration tests", {
    skip: !RUN_INTEGRATION
}, async (t) => {
    const uri = process.env.MONGODB_URI;

    assert.ok(uri, "MONGODB_URI is required");

    const connection = await mongoose.createConnection(uri, {
        dbName: TEST_DB_NAME,
        serverSelectionTimeoutMS: 15000
    }).asPromise();

    const LedgerEntry = connection.model(
        "LedgerEntry",
        ledgerEntrySchema
    );

    const tenantA = `billing-a-${crypto.randomUUID()}`;
    const tenantB = `billing-b-${crypto.randomUUID()}`;

    const runTransaction = async (callback) => {
        const session = await connection.startSession();

        try {
            session.startTransaction();

            const result = await callback(session);

            await session.commitTransaction();

            return result;
        } catch (error) {
            if (session.inTransaction()) {
                await session.abortTransaction();
            }

            throw error;
        } finally {
            await session.endSession();
        }
    };

    try {
        assert.equal(connection.name, TEST_DB_NAME);

        await LedgerEntry.init();

        await t.test("creates a debit entry through billing service", async () => {
            const entry = await runTransaction((session) =>
                createLedgerEntry({
                    LedgerEntry,
                    tenantId: tenantA,
                    entryType: "debit",
                    amount: "1500.25",
                    description: "Integration debit",
                    session
                })
            );

            assert.equal(entry.entryType, "debit");
            assert.equal(entry.amount.toString(), "1500.25");
            assert.equal(entry.currency, "INR");
        });

        await t.test("creates a credit entry through billing service", async () => {
            const entry = await runTransaction((session) =>
                createLedgerEntry({
                    LedgerEntry,
                    tenantId: tenantA,
                    entryType: "credit",
                    amount: "2500.75",
                    description: "Integration credit",
                    session
                })
            );

            assert.equal(entry.entryType, "credit");
            assert.equal(entry.amount.toString(), "2500.75");
        });

        await t.test("preserves Decimal128 precision", async () => {
            const amount = "123456789012345.123456789";

            const entry = await runTransaction((session) =>
                createLedgerEntry({
                    LedgerEntry,
                    tenantId: tenantA,
                    entryType: "debit",
                    amount,
                    session
                })
            );

            assert.equal(entry.amount.toString(), amount);
            assert.ok(
                entry.amount instanceof mongoose.Types.Decimal128
            );
        });

        await t.test("maps duplicate entry errors correctly", async () => {
            const fixedId = `duplicate-${crypto.randomUUID()}`;
            const originalRandomUUID = crypto.randomUUID;

            try {
                crypto.randomUUID = () => fixedId;

                await runTransaction((session) =>
                    createLedgerEntry({
                        LedgerEntry,
                        tenantId: tenantA,
                        entryType: "debit",
                        amount: "100",
                        session
                    })
                );

                await assert.rejects(
                    runTransaction((session) =>
                        createLedgerEntry({
                            LedgerEntry,
                            tenantId: tenantA,
                            entryType: "debit",
                            amount: "100",
                            session
                        })
                    ),
                    (error) =>
                        error.code === "DUPLICATE_LEDGER_ENTRY"
                );
            } finally {
                crypto.randomUUID = originalRandomUUID;
            }
        });

        await t.test("isolates ledger entries by tenant", async () => {
            await runTransaction((session) =>
                createLedgerEntry({
                    LedgerEntry,
                    tenantId: tenantA,
                    entryType: "debit",
                    amount: "500",
                    session
                })
            );

            const tenantAEntries = await getTenantLedgerEntries({
                LedgerEntry,
                tenantId: tenantA
            });

            const tenantBEntries = await getTenantLedgerEntries({
                LedgerEntry,
                tenantId: tenantB
            });

            assert.ok(tenantAEntries.length > 0);
            assert.equal(tenantBEntries.length, 0);
        });

        await t.test("rolls back ledger entries when transaction aborts", async () => {
            const rollbackTenant = `rollback-${crypto.randomUUID()}`;
            let createdEntryId;

            const session = await connection.startSession();

            try {
                session.startTransaction();

                const entry = await createLedgerEntry({
                    LedgerEntry,
                    tenantId: rollbackTenant,
                    entryType: "debit",
                    amount: "999",
                    session
                });

                createdEntryId = entry.entryId;

                assert.ok(createdEntryId);

                await session.abortTransaction();
            } finally {
                await session.endSession();
            }

            const rolledBackEntry = await LedgerEntry.findOne({
                tenantId: rollbackTenant,
                entryId: createdEntryId
            });

            assert.equal(rolledBackEntry, null);
        });

        console.log("Billing ledger MongoDB integration tests completed");
    } finally {
        await LedgerEntry.deleteMany({
            tenantId: { $in: [tenantA, tenantB] }
        });

        await connection.close();
    }
});
