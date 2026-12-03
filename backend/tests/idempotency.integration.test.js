
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");

require("dotenv").config({
    path: path.resolve(__dirname, "../../Database/.env")
});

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

const enabled = process.env.RUN_MONGODB_INTEGRATION === "true";

test(
    "Idempotency MongoDB integration",
    { skip: !enabled },
    async t => {
        const tenantId = process.env.TEST_TENANT_ID;

        assert.ok(
            tenantId,
            "TEST_TENANT_ID must be configured in Database/.env"
        );

        try {
            await connectDB();

            const tenant = await getTenantDatabase(tenantId);

            assert.equal(
                tenant.tenant.databaseName,
                "ledgerguard_idempotency_test",
                "Integration tests must use the dedicated test database"
            );

            const prefix = `integration-${crypto.randomUUID()}`;
            const payload = { amount: 500, currency: "INR" };
            const requestHash = createRequestHash(payload);
            const key = `${prefix}-replay`;
            const response = {
                success: true,
                transactionId: prefix
            };

            // Ensure the unique compound index exists before duplicate tests.
            await tenant.models.Idempotency.init();

            // Test 1: Reservation and response replay
            await t.test(
                "reservation and response replay",
                async () => {
                    await executeTransaction(
                        tenantId,
                        async ({ session, models }) => {
                            const reservation =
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
                                transactionId: reservation.transactionId,
                                response,
                                session
                            });
                        }
                    );

                    await executeTransaction(
                        tenantId,
                        async ({ session, models }) => {
                            const existingRecord =
                                await findExistingIdempotencyRecord({
                                    Idempotency: models.Idempotency,
                                    tenantId,
                                    idempotencyKey: key,
                                    session
                                });

                            const result =
                                validateExistingIdempotencyRecord({
                                    existingRecord,
                                    requestHash
                                });

                            assert.equal(result.action, "replay");
                            assert.deepEqual(result.response, response);
                        }
                    );
                }
            );

            // Test 2: Duplicate-key handling
            await t.test(
                "duplicate-key handling",
                async () => {
                    await assert.rejects(
                        () =>
                            executeTransaction(
                                tenantId,
                                async ({ session, models }) => {
                                    const duplicate =
                                        new models.Idempotency({
                                            tenantId,
                                            idempotencyKey: key,
                                            requestHash,
                                            status: "processing",
                                            transactionId: `duplicate-test-${Date.now()}`
                                        });

                                    await duplicate.save({ session });
                                }
                            ),
                        error => error.code === 11000
                    );

                    await assert.rejects(
                        () =>
                            executeTransaction(
                                tenantId,
                                async ({ session, models }) => {
                                    await reserveIdempotencyKey({
                                        Idempotency: models.Idempotency,
                                        tenantId,
                                        idempotencyKey: key,
                                        requestHash,
                                        session
                                    });
                                }
                            ),
                        error =>
                            error.code ===
                            "IDEMPOTENCY_KEY_ALREADY_EXISTS"
                    );
                }
            );

            // Test 3: Concurrent requests
            await t.test(
                "concurrent requests allow only one reservation",
                async () => {
                    const concurrentKey = `${prefix}-concurrent`;

                    const attempts = await Promise.allSettled([
                        executeTransaction(
                            tenantId,
                            async ({ session, models }) => {
                                return reserveIdempotencyKey({
                                    Idempotency: models.Idempotency,
                                    tenantId,
                                    idempotencyKey: concurrentKey,
                                    requestHash,
                                    session
                                });
                            }
                        ),
                        executeTransaction(
                            tenantId,
                            async ({ session, models }) => {
                                return reserveIdempotencyKey({
                                    Idempotency: models.Idempotency,
                                    tenantId,
                                    idempotencyKey: concurrentKey,
                                    requestHash,
                                    session
                                });
                            }
                        )
                    ]);

                    const fulfilled = attempts.filter(
                        result => result.status === "fulfilled"
                    );

                    const rejected = attempts.filter(
                        result => result.status === "rejected"
                    );

                    assert.equal(fulfilled.length, 1);
                    assert.equal(rejected.length, 1);

                    const recordCount =
                        await tenant.models.Idempotency.countDocuments({
                            tenantId,
                            idempotencyKey: concurrentKey
                        });

                    assert.equal(recordCount, 1);
                }
            );

            // Test 4: Transaction rollback
            await t.test(
                "transaction rollback removes reservation",
                async () => {
                    const rollbackKey = `${prefix}-rollback`;

                    await assert.rejects(
                        () =>
                            executeTransaction(
                                tenantId,
                                async ({ session, models }) => {
                                    await reserveIdempotencyKey({
                                        Idempotency: models.Idempotency,
                                        tenantId,
                                        idempotencyKey: rollbackKey,
                                        requestHash,
                                        session
                                    });

                                    throw new Error(
                                        "Intentional rollback test"
                                    );
                                }
                            ),
                        /Intentional rollback test/
                    );

                    const record =
                        await tenant.models.Idempotency.findOne({
                            tenantId,
                            idempotencyKey: rollbackKey
                        });

                    assert.equal(record, null);
                }
            );
        } finally {
            await mongoose.disconnect();
        }
    }
);
