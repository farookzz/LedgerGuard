const { test, mock } = require("node:test");
const assert = require("node:assert/strict");

const tenantDatabase = require("../../Database/config/tenantDatabase");
const tenantMiddleware = require("../src/middleware/tenantMiddleware");

function createResponse() {
    return {
        statusCode: null,
        body: null,

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(data) {
            this.body = data;
            return this;
        }
    };
}

test("Missing tenant ID should return 403", async () => {
    const req = {
        user: {},
        requestId: "test-request-001"
    };

    const res = createResponse();
    let nextCalled = false;

    await tenantMiddleware(req, res, () => {
        nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(
        res.body.message,
        "Tenant information is missing from token."
    );
    assert.equal(nextCalled, false);
});

test("Missing user should return 403", async () => {
    const req = {
        requestId: "test-request-002"
    };

    const res = createResponse();

    await tenantMiddleware(req, res, () => {});

    assert.equal(res.statusCode, 403);
    assert.equal(
        res.body.message,
        "Tenant information is missing from token."
    );
});

test("Successful tenant resolution should attach tenant context", async (t) => {
    const tenantContext = {
        tenant: { tenantId: "tenant123", status: "active" },
        connection: { name: "tenant_connection" },
        models: { Invoice: "InvoiceModel" }
    };

    t.mock.method(
        tenantDatabase,
        "getTenantDatabase",
        async (tenantId) => {
            assert.equal(tenantId, "tenant123");
            return tenantContext;
        }
    );

    const req = {
        user: { tenantId: "tenant123" },
        requestId: "test-request-003"
    };

    const res = createResponse();
    let nextCalled = false;

    await tenantMiddleware(req, res, () => {
        nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.tenant, tenantContext.tenant);
    assert.equal(req.tenantDb, tenantContext.connection);
    assert.equal(req.models, tenantContext.models);
    assert.equal(res.statusCode, null);
});

test("Database resolution failure should return 503", async (t) => {
    const databaseError = new Error("Sensitive database connection details");
    databaseError.code = "DATABASE_UNAVAILABLE";

    t.mock.method(
        tenantDatabase,
        "getTenantDatabase",
        async () => {
            throw databaseError;
        }
    );

    const req = {
        user: { tenantId: "tenant123" },
        requestId: "test-request-004"
    };

    const res = createResponse();

    await tenantMiddleware(req, res, () => {});

    assert.equal(res.statusCode, 503);
    assert.equal(
        res.body.message,
        "Tenant service temporarily unavailable."
    );
});

test("Tenant errors should log request ID without sensitive information", async (t) => {
    const tenantError = new Error("Sensitive token and database password");
    tenantError.code = "TENANT_ACCESS_DENIED";

    t.mock.method(
        tenantDatabase,
        "getTenantDatabase",
        async () => {
            throw tenantError;
        }
    );

    let loggedMessage = "";

    t.mock.method(console, "error", (message) => {
        loggedMessage += message;
    });

    const req = {
        user: { tenantId: "tenant123" },
        requestId: "test-request-005"
    };

    const res = createResponse();

    await tenantMiddleware(req, res, () => {});

    const log = JSON.parse(loggedMessage);

    assert.equal(res.statusCode, 403);
    assert.equal(log.requestId, "test-request-005");
    assert.equal(log.level, "error");
    assert.equal(log.errorCode, "TENANT_ACCESS_DENIED");
    assert.equal(loggedMessage.includes("Sensitive token"), false);
    assert.equal(loggedMessage.includes("database password"), false);
});

