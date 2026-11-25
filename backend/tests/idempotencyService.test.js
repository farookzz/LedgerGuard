
const test = require("node:test");
const assert = require("node:assert/strict");

const {
    createRequestHash,
    findExistingIdempotencyRecord,
    validateExistingIdempotencyRecord,
    reserveIdempotencyKey,
    completeIdempotencyRecord
} = require("../src/services/idempotencyService");

// 1. Request hash should be consistent regardless of object key order
test("createRequestHash generates the same hash for equivalent payloads", () => {
    const first = createRequestHash({
        amount: 100,
        currency: "INR"
    });

    const second = createRequestHash({
        currency: "INR",
        amount: 100
    });

    assert.equal(first, second);
});

// 2. Different payloads should generate different hashes
test("createRequestHash generates different hashes for different payloads", () => {
    const first = createRequestHash({ amount: 100 });
    const second = createRequestHash({ amount: 200 });

    assert.notEqual(first, second);
});

// 3. Reject invalid payload
test("createRequestHash rejects an undefined payload", () => {
    assert.throws(
        () => createRequestHash(undefined),
        /Invalid request payload/
    );
});

// 4. No existing record should allow processing
test("validateExistingIdempotencyRecord allows a new request", () => {
    const result = validateExistingIdempotencyRecord({
        existingRecord: null,
        requestHash: "hash123"
    });

    assert.deepEqual(result, { action: "proceed" });
});

// 5. Same key with different payload should return conflict
test("validateExistingIdempotencyRecord rejects a different request hash", () => {
    const existingRecord = {
        requestHash: "old-hash",
        status: "completed"
    };

    assert.throws(
        () => validateExistingIdempotencyRecord({
            existingRecord,
            requestHash: "new-hash"
        }),
        (error) => error.statusCode === 409
    );
});

// 6. Completed request should replay the original response
test("validateExistingIdempotencyRecord replays a completed response", () => {
    const response = { transactionId: "txn123" };

    const result = validateExistingIdempotencyRecord({
        existingRecord: {
            requestHash: "hash123",
            status: "completed",
            response
        },
        requestHash: "hash123"
    });

    assert.equal(result.action, "replay");
    assert.deepEqual(result.response, response);
});

// 7. Processing request should be identified
test("validateExistingIdempotencyRecord identifies an in-progress request", () => {
    const result = validateExistingIdempotencyRecord({
        existingRecord: {
            requestHash: "hash123",
            status: "processing"
        },
        requestHash: "hash123"
    });

    assert.deepEqual(result, { action: "in_progress" });
});

// 8. Failed request should be identified
test("validateExistingIdempotencyRecord identifies a failed request", () => {
    const result = validateExistingIdempotencyRecord({
        existingRecord: {
            requestHash: "hash123",
            status: "failed"
        },
        requestHash: "hash123"
    });

    assert.deepEqual(result, { action: "failed" });
});

// 9. Existing record lookup should pass the MongoDB session
test("findExistingIdempotencyRecord passes the supplied session", async () => {
    const session = { id: "test-session" };
    let receivedSession;

    const Idempotency = {
        findOne() {
            return {
                session(value) {
                    receivedSession = value;
                    return this;
                },
                exec: async () => null
            };
        }
    };

    await findExistingIdempotencyRecord({
        Idempotency,
        tenantId: "tenant1",
        idempotencyKey: "key1",
        session
    });

    assert.equal(receivedSession, session);
});

// 10. Reservation should save the record using the supplied session
test("reserveIdempotencyKey saves a processing record with the session", async () => {
    const session = { id: "test-session" };
    let savedOptions;
    let savedRecord;

    class MockIdempotency {
        constructor(data) {
            Object.assign(this, data);
            savedRecord = this;
        }

        async save(options) {
            savedOptions = options;
            return this;
        }
    }

    const result = await reserveIdempotencyKey({
        Idempotency: MockIdempotency,
        tenantId: "tenant1",
        idempotencyKey: "key1",
        requestHash: "hash123",
        session
    });

    assert.equal(savedOptions.session, session);
    assert.equal(savedRecord.status, "processing");
    assert.equal(savedRecord.tenantId, "tenant1");
    assert.ok(savedRecord.transactionId);
    assert.equal(result, savedRecord);
});

// 11. Reservation should require a session
test("reserveIdempotencyKey rejects a missing session", async () => {
    await assert.rejects(
        reserveIdempotencyKey({
            Idempotency: class {},
            tenantId: "tenant1",
            idempotencyKey: "key1",
            requestHash: "hash123"
        }),
        /MongoDB session is required/
    );
});

// 12. Completion should update the record using the same session
test("completeIdempotencyRecord completes a record with the session", async () => {
    const session = { id: "test-session" };
    const response = { transactionId: "txn123" };

    let receivedQuery;
    let receivedUpdate;
    let receivedOptions;

    const expectedRecord = {
        tenantId: "tenant1",
        idempotencyKey: "key1",
        status: "completed"
    };

    const Idempotency = {
        async findOneAndUpdate(query, update, options) {
            receivedQuery = query;
            receivedUpdate = update;
            receivedOptions = options;
            return expectedRecord;
        }
    };

    const result = await completeIdempotencyRecord({
        Idempotency,
        tenantId: "tenant1",
        idempotencyKey: "key1",
        response,
        session
    });

    assert.equal(receivedQuery.status, "processing");
    assert.equal(receivedUpdate.$set.status, "completed");
    assert.deepEqual(receivedUpdate.$set.response, response);
    assert.equal(receivedOptions.session, session);
    assert.equal(result, expectedRecord);
});

// 13. Completion should require a session
test("completeIdempotencyRecord rejects a missing session", async () => {
    await assert.rejects(
        completeIdempotencyRecord({
            Idempotency: {},
            tenantId: "tenant1",
            idempotencyKey: "key1",
            response: {}
        }),
        /MongoDB session is required/
    );
});
