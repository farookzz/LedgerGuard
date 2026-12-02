
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const Module = require("node:module");
const path = require("node:path");

const state = {
    records: new Map(),
    transactionCalls: 0,
    ledgerCalls: 0,
    ledgerError: null
};

const mockSession = {
    inTransaction: () => true
};

const mockModels = {
    Idempotency: {
        findOne(filter) {
            return {
                exec: async () =>
                    state.records.get(
                        `${filter.tenantId}:${filter.idempotencyKey}`
                    ) || null
            };
        }
    },
    LedgerEntry: {}
};

const mocks = {
    "../middleware/authMiddleware": (req, res, next) => {
        req.user = { tenantId: "tenant1" };
        next();
    },

    "../middleware/tenantMiddleware": (req, res, next) => {
        req.tenant = {};
        req.tenantDb = {};
        req.models = mockModels;
        next();
    },

    "../../../Database/utils/transaction": {
        executeTransaction: async (tenantId, callback) => {
            state.transactionCalls++;

            return callback({
                session: mockSession,
                models: mockModels
            });
        }
    },

    "../services/idempotencyService": {
        createRequestHash: (payload) =>
            JSON.stringify(payload),

        validateExistingIdempotencyRecord: ({
            existingRecord,
            requestHash
        }) => {
            if (!existingRecord) {
                return { action: "proceed" };
            }

            if (existingRecord.requestHash !== requestHash) {
                const error = new Error(
                    "Idempotency key was used with a different request"
                );
                error.statusCode = 409;
                error.code = "IDEMPOTENCY_KEY_CONFLICT";
                throw error;
            }

            if (existingRecord.status === "completed") {
                return {
                    action: "replay",
                    response: existingRecord.response
                };
            }

            return { action: "in_progress" };
        },

        reserveIdempotencyKey: async ({
            tenantId,
            idempotencyKey,
            requestHash
        }) => {
            const transactionId = "test-transaction-id";

            state.records.set(
                `${tenantId}:${idempotencyKey}`,
                {
                    requestHash,
                    status: "processing",
                    transactionId
                }
            );

            return { transactionId };
        },

        completeIdempotencyRecord: async ({
            tenantId,
            idempotencyKey,
            transactionId,
            response
        }) => {
            const key = `${tenantId}:${idempotencyKey}`;
            const record = state.records.get(key);

            assert.equal(record.transactionId, transactionId);

            state.records.set(key, {
                ...record,
                status: "completed",
                response
            });
        },

        markIdempotencyRecordAsFailed: async ({
            tenantId,
            idempotencyKey,
            transactionId
        }) => {
            const key = `${tenantId}:${idempotencyKey}`;
            const record = state.records.get(key);

            if (record && record.transactionId === transactionId) {
                state.records.set(key, {
                    ...record,
                    status: "failed"
                });
            }
        }
    },

    "../services/billingLedgerService": {
        createLedgerEntry: async (data) => {
            state.ledgerCalls++;

            if (state.ledgerError) {
                throw state.ledgerError;
            }

            return {
                toObject: () => ({
                    entryId: "entry-test-001",
                    tenantId: data.tenantId,
                    entryType: data.entryType,
                    amount: {
                        toString: () => String(data.amount)
                    },
                    currency: data.currency,
                    description: data.description,
                    status: "completed"
                })
            };
        }
    }
};

const originalLoad = Module._load;
const routePath = path.resolve(
    __dirname,
    "../src/routes/billingRoutes.js"
);

Module._load = function (request, parent, isMain) {
    if (parent && parent.filename === routePath &&
        Object.prototype.hasOwnProperty.call(mocks, request)) {
        return mocks[request];
    }

    return originalLoad.call(this, request, parent, isMain);
};

const billingRoutes = require(routePath);

Module._load = originalLoad;

const app = express();
app.use(express.json());
app.use("/api/billing", billingRoutes);

let server;
let baseUrl;

test.before(async () => {
    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", resolve);
    });

    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
});

test.after(async () => {
    await new Promise((resolve, reject) => {
        server.close((error) => {
            if (error) reject(error);
            else resolve();
        });
    });
});

test.beforeEach(() => {
    state.records.clear();
    state.transactionCalls = 0;
    state.ledgerCalls = 0;
    state.ledgerError = null;
});

const validPayload = {
    entryType: "debit",
    amount: "1500.00",
    currency: "INR",
    description: "Test billing entry"
};

const sendBillingRequest = async ({
    key = "test-key",
    body = validPayload
} = {}) => {
    return fetch(`${baseUrl}/api/billing/ledger`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...(key !== null ? { "Idempotency-Key": key } : {})
        },
        body: JSON.stringify(body)
    });
};

test("returns 400 when Idempotency-Key is missing", async () => {
    const response = await sendBillingRequest({ key: null });

    assert.equal(response.status, 400);

    const body = await response.json();
    assert.equal(body.success, false);
    assert.match(body.message, /Idempotency-Key/);
    assert.equal(state.ledgerCalls, 0);
});

test("returns 400 for an invalid entry type", async () => {
    const response = await sendBillingRequest({
        body: {
            ...validPayload,
            entryType: "transfer"
        }
    });

    assert.equal(response.status, 400);

    const body = await response.json();
    assert.equal(body.success, false);
    assert.match(body.message, /Entry type/);
    assert.equal(state.ledgerCalls, 0);
});

test("returns 400 when amount is zero", async () => {
    const response = await sendBillingRequest({
        body: {
            ...validPayload,
            amount: "0"
        }
    });

    assert.equal(response.status, 400);
    assert.equal(state.ledgerCalls, 0);
});

test("creates a ledger entry successfully", async () => {
    const response = await sendBillingRequest();

    assert.equal(response.status, 201);

    const body = await response.json();

    assert.equal(body.success, true);
    assert.equal(body.data.entryId, "entry-test-001");
    assert.equal(body.data.amount, "1500.00");
    assert.equal(state.ledgerCalls, 1);
    assert.equal(state.transactionCalls, 2);

    const record = state.records.get("tenant1:test-key");
    assert.equal(record.status, "completed");
    assert.ok(record.response);
});

test("replays a completed request without creating another ledger entry", async () => {
    const firstResponse = await sendBillingRequest();
    const firstBody = await firstResponse.json();

    const secondResponse = await sendBillingRequest();
    const secondBody = await secondResponse.json();

    assert.equal(firstResponse.status, 201);
    assert.equal(secondResponse.status, 201);
    assert.deepEqual(secondBody, firstBody);
    assert.equal(state.ledgerCalls, 1);
    assert.equal(state.transactionCalls, 2);
});

test("returns 409 when the same key is used with a different payload", async () => {
    await sendBillingRequest();

    const response = await sendBillingRequest({
        body: {
            ...validPayload,
            amount: "2500.00"
        }
    });

    assert.equal(response.status, 409);

    const body = await response.json();
    assert.equal(body.success, false);
    assert.equal(body.code, "IDEMPOTENCY_KEY_CONFLICT");
    assert.equal(state.ledgerCalls, 1);
});

test("returns 409 when the same request is already processing", async () => {
    state.records.set("tenant1:test-key", {
        requestHash: JSON.stringify({
            invoiceId: null,
            entryType: "debit",
            amount: "1500.00",
            currency: "INR",
            description: "Test billing entry"
        }),
        status: "processing",
        transactionId: "existing-transaction"
    });

    const response = await sendBillingRequest();

    assert.equal(response.status, 409);

    const body = await response.json();
    assert.equal(body.code, "IDEMPOTENCY_REQUEST_IN_PROGRESS");
    assert.equal(state.ledgerCalls, 0);
});

test("returns 500 and marks the reservation failed when ledger creation fails", async () => {
    state.ledgerError = new Error("Simulated ledger failure");

    const response = await sendBillingRequest();

    assert.equal(response.status, 500);

    const body = await response.json();
    assert.equal(body.success, false);
    assert.equal(body.code, "BILLING_REQUEST_FAILED");

    const record = state.records.get("tenant1:test-key");
    assert.equal(record.status, "failed");
    assert.equal(state.ledgerCalls, 1);
    assert.equal(state.transactionCalls, 3);
});
