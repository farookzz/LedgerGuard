const { test } = require("node:test");
const assert = require("node:assert/strict");

process.env.JWT_SECRET = "test-only-secret-for-auth-tests";

const jwt = require("jsonwebtoken");
const { generateToken } = require("../src/utils/jwt");
const authMiddleware = require("../src/middleware/authMiddleware");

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

test("Missing authorization header should return 401", () => {
    const req = { headers: {} };
    const res = createResponse();
    let nextCalled = false;

    authMiddleware(req, res, () => {
        nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
});

test("Malformed authorization header should return 401", () => {
    const req = { headers: { authorization: "Basic abc123" } };
    const res = createResponse();

    authMiddleware(req, res, () => {});

    assert.equal(res.statusCode, 401);
});

test("Empty Bearer token should return 401", () => {
    const req = { headers: { authorization: "Bearer " } };
    const res = createResponse();

    authMiddleware(req, res, () => {});

    assert.equal(res.statusCode, 401);
});

test("Valid Bearer token should authenticate user", () => {
    const token = generateToken({
        userId: "user123",
        tenantId: "tenant123",
        role: "user"
    });

    const req = {
        headers: { authorization: `Bearer ${token}` }
    };

    const res = createResponse();
    let nextCalled = false;

    authMiddleware(req, res, () => {
        nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user.userId, "user123");
    assert.equal(req.user.tenantId, "tenant123");
});

test("Invalid token should return 401", () => {
    const req = {
        headers: { authorization: "Bearer invalid-token" }
    };

    const res = createResponse();

    authMiddleware(req, res, () => {});

    assert.equal(res.statusCode, 401);
    assert.equal(res.body.message, "Invalid or expired token.");
});

test("Token signed with another secret should return 401", () => {
    const token = jwt.sign(
        {
            userId: "user123",
            tenantId: "tenant123",
            role: "user"
        },
        "different-test-secret"
    );

    const req = {
        headers: { authorization: `Bearer ${token}` }
    };

    const res = createResponse();

    authMiddleware(req, res, () => {});

    assert.equal(res.statusCode, 401);
    assert.equal(res.body.message, "Invalid or expired token.");
});

test("Token signed with unsupported algorithm should return 401", () => {
    const token = jwt.sign(
        {
            userId: "user123",
            tenantId: "tenant123",
            role: "user"
        },
        process.env.JWT_SECRET,
        {
            algorithm: "HS384"
        }
    );

    const req = {
        headers: { authorization: `Bearer ${token}` }
    };

    const res = createResponse();

    authMiddleware(req, res, () => {});

    assert.equal(res.statusCode, 401);
    assert.equal(res.body.message, "Invalid or expired token.");
});
