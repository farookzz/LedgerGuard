
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const crypto = require("node:crypto");

require("dotenv").config({
    path: path.resolve(__dirname, "../../Database/.env")
});

const { connectDB, mongoose } = require("../../Database/config/database");
const { getTenantDatabase } = require("../../Database/config/tenantDatabase");
const { generateToken } = require("../src/utils/jwt");
const app = require("../src/app");

const enabled = process.env.RUN_MONGODB_INTEGRATION === "true";

test(
    "Complete billing workflow MongoDB integration",
    { skip: !enabled },
    async () => {
        const tenantId = process.env.TEST_TENANT_ID;

        assert.ok(
            tenantId,
            "TEST_TENANT_ID must be configured in Database/.env"
        );

        assert.ok(
            process.env.JWT_SECRET,
            "JWT_SECRET must be configured"
        );

        let server;
        let tenantModels;

        const prefix = `billing-integration-${crypto.randomUUID()}`;
        const usedKeys = [];
        const usedDescriptions = [];

        try {
            await connectDB();

            const tenant = await getTenantDatabase(tenantId);

            assert.equal(
                tenant.tenant.databaseName,
                "ledgerguard_idempotency_test",
                "Integration tests must use the dedicated test database"
            );

            tenantModels = tenant.models;

            await Promise.all([
                tenantModels.LedgerEntry.init(),
                tenantModels.Idempotency.init()
            ]);

            const token = generateToken({ tenantId });

            server = app.listen(0, "127.0.0.1");

            await new Promise((resolve, reject) => {
                server.once("listening", resolve);
                server.once("error", reject);
            });

            const baseUrl = `http://127.0.0.1:${server.address().port}`;

            const sendRequest = (idempotencyKey, description) => {
                const payload = {
                    entryType: "debit",
                    amount: "1500.00",
                    currency: "INR",
                    description
                };

                return fetch(`${baseUrl}/api/billing/ledger`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`,
                        "Idempotency-Key": idempotencyKey
                    },
                    body: JSON.stringify(payload)
                });
            };

            const countLedgerEntries = (description) =>
                tenantModels.LedgerEntry.countDocuments({
                    tenantId,
                    description
                });

            // -------------------------------------------------
            // TEST 1, 2 and 3:
            // Reservation, atomic billing completion and replay.
            // -------------------------------------------------

            const successKey = `${prefix}-success`;
            const successDescription = `${prefix}-success-entry`;

            usedKeys.push(successKey);
            usedDescriptions.push(successDescription);

            const firstResponse = await sendRequest(
                successKey,
                successDescription
            );

            const firstBody = await firstResponse.json();

            assert.equal(firstResponse.status, 201);
            assert.equal(firstBody.success, true);
            assert.equal(
                firstBody.message,
                "Ledger entry created successfully"
            );
            assert.equal(firstBody.data.tenantId, tenantId);
            assert.equal(firstBody.data.entryType, "debit");
            assert.equal(firstBody.data.amount, "1500.00");
            assert.equal(firstBody.data.currency, "INR");

            const storedRecord =
                await tenantModels.Idempotency.findOne({
                    tenantId,
                    idempotencyKey: successKey
                });

            assert.ok(storedRecord, "Reservation must exist in MongoDB");
            assert.ok(
                storedRecord.transactionId,
                "Reservation must have an ownership transaction ID"
            );
            assert.equal(storedRecord.status, "completed");

            assert.equal(
                storedRecord.response.statusCode,
                201
            );

            assert.deepEqual(
                JSON.parse(JSON.stringify(storedRecord.response.body)),
                firstBody
            );

            const ledgerEntry =
                await tenantModels.LedgerEntry.findOne({
                    tenantId,
                    entryId: firstBody.data.entryId
                });

            assert.ok(ledgerEntry, "Ledger entry must be persisted");
            assert.equal(ledgerEntry.amount.toString(), "1500.00");
            assert.equal(ledgerEntry.status, "completed");

            assert.equal(
                await countLedgerEntries(successDescription),
                1
            );

            // Replay the completed request.
            const replayResponse = await sendRequest(
                successKey,
                successDescription
            );

            const replayBody = await replayResponse.json();

            assert.equal(replayResponse.status, 201);
            assert.deepEqual(
                replayBody,
                firstBody,
                "Completed request must replay the original response"
            );

            assert.equal(
                await countLedgerEntries(successDescription),
                1,
                "Replay must not create another ledger entry"
            );

            console.log("PASS: Reservation, completion and replay");

            // -------------------------------------------------
            // TEST 4:
            // Fail the billing transaction and retry the same key.
            // -------------------------------------------------

            const failedKey = `${prefix}-failure`;
            const failedDescription = `${prefix}-failure-entry`;

            usedKeys.push(failedKey);
            usedDescriptions.push(failedDescription);

            const originalFindOneAndUpdate =
                tenantModels.Idempotency.findOneAndUpdate;

            let failedResponse;

            try {
                // Inject a failure specifically during completion.
                // The ledger save has already happened in this transaction.
                tenantModels.Idempotency.findOneAndUpdate =
                    function (filter, update, options) {
                        if (update?.$set?.status === "completed") {
                            throw new Error(
                                "Integration test: simulated completion failure"
                            );
                        }

                        return originalFindOneAndUpdate.call(
                            this,
                            filter,
                            update,
                            options
                        );
                    };

                failedResponse = await sendRequest(
                    failedKey,
                    failedDescription
                );
            } finally {
                // Restore the real MongoDB model method.
                tenantModels.Idempotency.findOneAndUpdate =
                    originalFindOneAndUpdate;
            }

            const failedBody = await failedResponse.json();

            assert.equal(
                failedResponse.status,
                500,
                "Injected transaction failure must return HTTP 500"
            );

            assert.equal(failedBody.success, false);

            // The ledger write must have rolled back.
            assert.equal(
                await countLedgerEntries(failedDescription),
                0,
                "Failed billing transaction must not persist a ledger entry"
            );

            // The reservation should remain, marked as failed.
            const failedRecord =
                await tenantModels.Idempotency.findOne({
                    tenantId,
                    idempotencyKey: failedKey
                });

            assert.ok(failedRecord);
            assert.equal(
                failedRecord.status,
                "failed",
                "Failed reservation must be persisted"
            );

            assert.equal(failedRecord.response, null);

            // Retry using exactly the same key and payload.
            const retryResponse = await sendRequest(
                failedKey,
                failedDescription
            );

            const retryBody = await retryResponse.json();

            assert.equal(
                retryResponse.status,
                201,
                "Retry must succeed using the same idempotency key"
            );

            assert.equal(retryBody.success, true);

            const retriedRecord =
                await tenantModels.Idempotency.findOne({
                    tenantId,
                    idempotencyKey: failedKey
                });

            assert.ok(retriedRecord);
            assert.equal(retriedRecord.status, "completed");

            assert.notEqual(
                retriedRecord.transactionId,
                failedRecord.transactionId,
                "Retry must own a new reservation transaction ID"
            );

            assert.equal(
                await countLedgerEntries(failedDescription),
                1,
                "Successful retry must create exactly one ledger entry"
            );

            console.log("PASS: Failed transaction rollback and same-key retry");

            // -------------------------------------------------
            // TEST 5:
            // Concurrent requests with the same idempotency key.
            // -------------------------------------------------

            const concurrentKey = `${prefix}-concurrent`;
            const concurrentDescription = `${prefix}-concurrent-entry`;

            usedKeys.push(concurrentKey);
            usedDescriptions.push(concurrentDescription);

            const [responseA, responseB] = await Promise.all([
                sendRequest(concurrentKey, concurrentDescription),
                sendRequest(concurrentKey, concurrentDescription)
            ]);

            const bodyA = await responseA.json();
            const bodyB = await responseB.json();

            console.log("Concurrent response A:", responseA.status, bodyA);
            console.log("Concurrent response B:", responseB.status, bodyB);

            const statuses = [
                responseA.status,
                responseB.status
            ].sort((a, b) => a - b);

            assert.ok(
                statuses[0] === 201 &&
                (statuses[1] === 201 || statuses[1] === 409),
                `Expected one successful request and one success or conflict. Got: ${statuses}`
            );

            if (responseA.status === 201 && responseB.status === 201) {
                assert.deepEqual(
                    bodyA,
                    bodyB,
                    "Concurrent successful responses must replay the same result"
                );
            }

            const successfulBody =
                responseA.status === 201 ? bodyA : bodyB;

            assert.equal(successfulBody.success, true);

            assert.equal(
                await countLedgerEntries(concurrentDescription),
                1,
                "Concurrent requests must create only one ledger entry"
            );

            const concurrentRecord =
                await tenantModels.Idempotency.findOne({
                    tenantId,
                    idempotencyKey: concurrentKey
                });

            assert.ok(concurrentRecord);
            assert.equal(concurrentRecord.status, "completed");

            console.log("PASS: Concurrent same-key request protection");

            console.log("\nAll five billing integration scenarios passed.");
        } finally {
            if (server) {
                await new Promise(resolve => {
                    server.close(() => resolve());
                });
            }

            if (
                tenantModels &&
                mongoose.connection.readyState === 1
            ) {
                await Promise.all([
                    tenantModels.LedgerEntry.deleteMany({
                        tenantId,
                        description: { $in: usedDescriptions }
                    }),
                    tenantModels.Idempotency.deleteMany({
                        tenantId,
                        idempotencyKey: { $in: usedKeys }
                    })
                ]);
            }

            await mongoose.disconnect();
        }
    }
);
