
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const {
    createLedgerEntry,
    getLedgerEntryById,
    getTenantLedgerEntries
} = require("../src/services/billingLedgerService");

const createSession = () => ({
    inTransaction: () => true
});

test("creates a debit ledger entry", async () => {
    let savedRecord;
    let savedOptions;

    class MockLedgerEntry {
        constructor(data) {
            Object.assign(this, data);
            savedRecord = this;
        }

        async save(options) {
            savedOptions = options;
            return this;
        }
    }

    const session = createSession();

    const result = await createLedgerEntry({
        LedgerEntry: MockLedgerEntry,
        tenantId: "tenant1",
        entryType: "debit",
        amount: "1500.00",
        session
    });

    assert.equal(result.entryType, "debit");
    assert.equal(result.tenantId, "tenant1");
    assert.equal(result.status, "completed");
    assert.equal(result.currency, "INR");
    assert.equal(result.amount.toString(), "1500.00");
    assert.ok(result.entryId);
    assert.equal(savedOptions.session, session);
    assert.equal(savedRecord, result);
});

test("creates a credit ledger entry", async () => {
    class MockLedgerEntry {
        constructor(data) {
            Object.assign(this, data);
        }

        async save() {
            return this;
        }
    }

    const result = await createLedgerEntry({
        LedgerEntry: MockLedgerEntry,
        tenantId: "tenant1",
        entryType: "credit",
        amount: 500,
        session: createSession()
    });

    assert.equal(result.entryType, "credit");
    assert.equal(result.amount.toString(), "500");
});

test("rejects an invalid entry type", async () => {
    await assert.rejects(
        createLedgerEntry({
            LedgerEntry: class {},
            tenantId: "tenant1",
            entryType: "transfer",
            amount: 100,
            session: createSession()
        }),
        /Entry type must be debit or credit/
    );
});

test("rejects zero amount", async () => {
    await assert.rejects(
        createLedgerEntry({
            LedgerEntry: class {},
            tenantId: "tenant1",
            entryType: "debit",
            amount: 0,
            session: createSession()
        }),
        /Amount must be greater than zero/
    );
});

test("rejects negative amount", async () => {
    await assert.rejects(
        createLedgerEntry({
            LedgerEntry: class {},
            tenantId: "tenant1",
            entryType: "debit",
            amount: -100,
            session: createSession()
        }),
        /Amount must be a valid positive number/
    );
});

test("rejects missing MongoDB session", async () => {
    await assert.rejects(
        createLedgerEntry({
            LedgerEntry: class {},
            tenantId: "tenant1",
            entryType: "debit",
            amount: 100
        }),
        /A valid MongoDB session is required/
    );
});

test("rejects missing tenant ID", async () => {
    await assert.rejects(
        createLedgerEntry({
            LedgerEntry: class {},
            tenantId: "",
            entryType: "debit",
            amount: 100,
            session: createSession()
        }),
        /A valid tenant ID is required/
    );
});

test("rejects invalid currency", async () => {
    await assert.rejects(
        createLedgerEntry({
            LedgerEntry: class {},
            tenantId: "tenant1",
            entryType: "debit",
            amount: 100,
            currency: "INVALID",
            session: createSession()
        }),
        /A valid three-letter currency code is required/
    );
});

test("converts currency to uppercase", async () => {
    class MockLedgerEntry {
        constructor(data) {
            Object.assign(this, data);
        }

        async save() {
            return this;
        }
    }

    const result = await createLedgerEntry({
        LedgerEntry: MockLedgerEntry,
        tenantId: "tenant1",
        entryType: "credit",
        amount: 100,
        currency: "inr",
        session: createSession()
    });

    assert.equal(result.currency, "INR");
});

test("handles duplicate ledger entry errors", async () => {
    class MockLedgerEntry {
        constructor(data) {
            Object.assign(this, data);
        }

        async save() {
            const error = new Error("Duplicate key");
            error.code = 11000;
            throw error;
        }
    }

    await assert.rejects(
        createLedgerEntry({
            LedgerEntry: MockLedgerEntry,
            tenantId: "tenant1",
            entryType: "debit",
            amount: 100,
            session: createSession()
        }),
        (error) => error.code === "DUPLICATE_LEDGER_ENTRY"
    );
});

test("retrieves a ledger entry by tenant and entry ID", async () => {
    let receivedFilter;

    const expectedRecord = {
        entryId: "entry123",
        tenantId: "tenant1"
    };

    const LedgerEntry = {
        findOne(filter) {
            receivedFilter = filter;

            return {
                exec: async () => expectedRecord
            };
        }
    };

    const result = await getLedgerEntryById({
        LedgerEntry,
        tenantId: "tenant1",
        entryId: "entry123"
    });

    assert.deepEqual(receivedFilter, {
        tenantId: "tenant1",
        entryId: "entry123"
    });

    assert.equal(result, expectedRecord);
});

// NEW TEST: Verify tenant isolation
test("prevents one tenant from retrieving another tenant's ledger entry", async () => {
    let receivedFilter;

    const storedRecord = {
        entryId: "entry123",
        tenantId: "tenant1"
    };

    const LedgerEntry = {
        findOne(filter) {
            receivedFilter = filter;

            return {
                exec: async () => {
                    if (
                        storedRecord.tenantId === filter.tenantId &&
                        storedRecord.entryId === filter.entryId
                    ) {
                        return storedRecord;
                    }

                    return null;
                }
            };
        }
    };

    const result = await getLedgerEntryById({
        LedgerEntry,
        tenantId: "tenant2",
        entryId: "entry123"
    });

    assert.deepEqual(receivedFilter, {
        tenantId: "tenant2",
        entryId: "entry123"
    });

    assert.equal(result, null);
});

test("retrieves entries using tenant-specific filters", async () => {
    let receivedFilter;
    let receivedLimit;
    let receivedSkip;

    const expectedRecords = [
        { entryId: "entry1", tenantId: "tenant1" }
    ];

    const LedgerEntry = {
        find(filter) {
            receivedFilter = filter;

            return {
                sort() {
                    return this;
                },
                skip(value) {
                    receivedSkip = value;
                    return this;
                },
                limit(value) {
                    receivedLimit = value;
                    return this;
                },
                exec: async () => expectedRecords
            };
        }
    };

    const result = await getTenantLedgerEntries({
        LedgerEntry,
        tenantId: "tenant1",
        entryType: "debit",
        limit: 20,
        skip: 0
    });

    assert.deepEqual(receivedFilter, {
        tenantId: "tenant1",
        entryType: "debit"
    });

    assert.equal(receivedLimit, 20);
    assert.equal(receivedSkip, 0);
    assert.deepEqual(result, expectedRecords);
});

test("passes MongoDB session to ledger lookup", async () => {
    const session = createSession();
    let receivedSession;

    const LedgerEntry = {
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

    await getLedgerEntryById({
        LedgerEntry,
        tenantId: "tenant1",
        entryId: "entry123",
        session
    });

    assert.equal(receivedSession, session);
});

test("rejects invalid pagination limit", async () => {
    await assert.rejects(
        getTenantLedgerEntries({
            LedgerEntry: {},
            tenantId: "tenant1",
            limit: 200
        }),
        /Limit must be between 1 and 100/
    );
});

test("rejects invalid ledger status filter", async () => {
    await assert.rejects(
        getTenantLedgerEntries({
            LedgerEntry: {},
            tenantId: "tenant1",
            status: "unknown"
        }),
        /Invalid ledger entry status/
    );
});

test("preserves Decimal128 precision for decimal string amounts", async () => {
    class FakeLedgerEntry {
        constructor(data) {
            Object.assign(this, data);
        }

        async save() {
            return this;
        }
    }

    const result = await createLedgerEntry({
        LedgerEntry: FakeLedgerEntry,
        tenantId: "tenant1",
        entryType: "debit",
        amount: "0.1234567890123456789012345678901234",
        session: createSession()
    });

    assert.equal(
        result.amount.toString(),
        "0.1234567890123456789012345678901234"
    );
});

test("rejects amounts exceeding 34 significant digits", async () => {
    await assert.rejects(
        createLedgerEntry({
            LedgerEntry: {},
            tenantId: "tenant1",
            entryType: "debit",
            amount: "12345678901234567890123456789012345",
            session: createSession()
        }),
        /Decimal128 precision/
    );
});

test("rejects fractional JavaScript numbers to prevent precision loss", async () => {
    await assert.rejects(
        createLedgerEntry({
            LedgerEntry: {},
            tenantId: "tenant1",
            entryType: "debit",
            amount: 1500.25,
            session: createSession()
        }),
        /provided as strings/
    );
});

test("preserves small decimal string amounts", async () => {
    class FakeLedgerEntry {
        constructor(data) {
            Object.assign(this, data);
        }

        async save() {
            return this;
        }
    }

    const result = await createLedgerEntry({
        LedgerEntry: FakeLedgerEntry,
        tenantId: "tenant1",
        entryType: "credit",
        amount: "0.000001",
        session: createSession()
    });

    assert.equal(result.amount.toString(), "0.000001");
});
