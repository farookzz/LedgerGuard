const { test } = require("node:test");
const assert = require("node:assert/strict");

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
