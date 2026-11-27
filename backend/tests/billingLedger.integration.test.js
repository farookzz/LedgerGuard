const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const crypto = require("crypto");
const path = require("path");
require("dotenv").config({
    path: path.resolve(__dirname, "../../Database/.env")
});

const ledgerEntrySchema = require("../../Database/models/LedgerEntry");

const RUN_INTEGRATION = process.env.RUN_MONGODB_INTEGRATION === "true";
const TEST_DB_NAME = "ledgerguard_billing_test";

test("MongoDB enforces the unique tenantId and entryId index", {
    skip: !RUN_INTEGRATION
}, async () => {
    const uri = process.env.MONGODB_URI;

    assert.ok(uri, "MONGODB_URI is required");

    const connection = await mongoose.createConnection(uri, {
        dbName: TEST_DB_NAME,
        serverSelectionTimeoutMS: 15000
    }).asPromise();

    const tenantId = `billing-test-${crypto.randomUUID()}`;

    try {
        assert.equal(connection.name, TEST_DB_NAME);

        const LedgerEntry = connection.model(
            "LedgerEntry",
            ledgerEntrySchema
        );

        await LedgerEntry.init();

        const entry = {
            entryId: `entry-${crypto.randomUUID()}`,
            tenantId,
            entryType: "debit",
            amount: mongoose.Types.Decimal128.fromString("1500.25"),
            currency: "INR",
            description: "Unique index integration test",
            status: "completed"
        };

        await LedgerEntry.create(entry);

        await assert.rejects(
            LedgerEntry.create(entry),
            error => error.code === 11000
        );

        console.log("MongoDB unique-index integration test passed");
    } finally {
        const LedgerEntry = connection.models.LedgerEntry;

        if (LedgerEntry) {
            await LedgerEntry.deleteMany({ tenantId });
        }

        await connection.close();
    }
});
