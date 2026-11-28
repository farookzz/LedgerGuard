const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const path = require("path");

require("dotenv").config({
    path: path.resolve(__dirname, "../../Database/.env")
});

const enabled = process.env.RUN_MONGODB_INTEGRATION === "true";

test("Idempotency MongoDB integration", { skip: !enabled }, async (t) => {
    const { connectDB, mongoose } = require("../../Database/config/database");
    const { getTenantDatabase } = require("../../Database/config/tenantDatabase");
    const { executeTransaction } = require("../../Database/utils/transaction");

    const {
        createRequestHash,
        findExistingIdempotencyRecord,
        validateExistingIdempotencyRecord,
        reserveIdempotencyKey,
        completeIdempotencyRecord
    } = require("../src/services/idempotencyService");

    const tenantId = process.env.TEST_TENANT_ID;

    assert.ok(tenantId, "TEST_TENANT_ID is required");

    await connectDB();

    try {
        const { tenant, models } = await getTenantDatabase(tenantId);

        assert.equal(
            tenant.databaseName,
            "ledgerguard_idempotency_test",
            "Integration tests must use the dedicated test database"
        );

        const prefix = `integration-${crypto.randomUUID()}`;
        const payload = { amount: 500, currency: "INR" };
        const requestHash = createRequestHash(payload);
        const key = `${prefix}-replay`;
        const response = { success: true, transactionId: prefix };

        // Test 1: Reservation and response replay
        await t.test("reservation and response replay", async () => {
            await executeTransaction(tenantId, async ({ session, models }) => {
                await reserveIdempotencyKey({
                    Idempotency: models.Idempotency,
                    tenantId,
                    idempotencyKey: key,
                    requestHash,
                    session
                });

                await completeIdempotencyRecord({
                    Idempotency: models.Idempotency,
                    tenantId,
                    idempotencyKey: key,
                    response,
                    session
                });
            });

            await executeTransaction(tenantId, async ({ session, models }) => {
                const existingRecord = await findExistingIdempotencyRecord({
                    Idempotency: models.Idempotency,
                    tenantId,
                    idempotencyKey: key,
                    session
                });

                const result = validateExistingIdempotencyRecord({
                    existingRecord,
                    requestHash
                });

                assert.equal(result.action, "replay");
                assert.deepEqual(result.response, response);
            });
        });

        // Test 2: Duplicate-key handling
        await t.test("duplicate-key handling", async () => {
            await assert.rejects(
                () => executeTransaction(tenantId, async ({ session, models }) => {
                    const duplicate = new models.Idempotency({
                        tenantId,
                        idempotencyKey: key,
                        requestHash,
                        status: "processing"
                    });

                    await duplicate.save({ session });
                }),
                error => error.code === 11000
            );

            await assert.rejects(
                () => executeTransaction(tenantId, async ({ session, models }) => {
                    await reserveIdempotencyKey({
                        Idempotency: models.Idempotency,
                        tenantId,
                        idempotencyKey: key,
                        requestHash,
                        session
                    });
                }),
                error => error.code === "IDEMPOTENCY_KEY_ALREADY_EXISTS"
            );
        });

        // Test 3: Concurrent requests
        await t.test("concurrent requests cannot reserve the same key", async () => {
            const concurrentKey = `${prefix}-concurrent`;

            const results = await Promise.allSettled([
                executeTransaction(tenantId, async ({ session, models }) => {
                    await reserveIdempotencyKey({
                        Idempotency: models.Idempotency,
                        tenantId,
                        idempotencyKey: concurrentKey,
                        requestHash,
                        session
                    });
                }),
                executeTransaction(tenantId, async ({ session, models }) => {
                    await reserveIdempotencyKey({
                        Idempotency: models.Idempotency,
                        tenantId,
                        idempotencyKey: concurrentKey,
                        requestHash,
                        session
                    });
                })
            ]);

            assert.equal(
                results.filter(r => r.status === "fulfilled").length,
                1,
                "Exactly one request should succeed"
            );

            assert.equal(
                results.filter(r => r.status === "rejected").length,
                1,
                "Exactly one request should fail"
            );

            const recordCount = await models.Idempotency.countDocuments({
                tenantId,
                idempotencyKey: concurrentKey
            });

            assert.equal(recordCount, 1);
        });

        // Test 4: Transaction rollback
        await t.test("transaction rollback", async () => {
            const rollbackKey = `${prefix}-rollback`;

            await assert.rejects(
                () => executeTransaction(tenantId, async ({ session, models }) => {
                    await reserveIdempotencyKey({
                        Idempotency: models.Idempotency,
                        tenantId,
                        idempotencyKey: rollbackKey,
                        requestHash,
                        session
                    });

                    throw new Error("Intentional rollback test");
                }),
                /Intentional rollback test/
            );

            const record = await models.Idempotency.findOne({
                tenantId,
                idempotencyKey: rollbackKey
            });

            assert.equal(record, null);
        });

    } finally {
        await mongoose.disconnect();
    }
});