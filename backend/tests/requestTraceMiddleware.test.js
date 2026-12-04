
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");

const requestTraceMiddleware = require("../src/middleware/requestTraceMiddleware");

function createMockRequest() {
    return {
        method: "GET",
        path: "/api/health"
    };
}

function createMockResponse() {
    const res = new EventEmitter();

    res.statusCode = 200;
    res.headers = {};

    res.setHeader = (name, value) => {
        res.headers[name] = value;
    };

    return res;
}

test("Request should receive a unique request ID", () => {
    const req1 = createMockRequest();
    const req2 = createMockRequest();

    const res1 = createMockResponse();
    const res2 = createMockResponse();

    requestTraceMiddleware(req1, res1, () => {});
    requestTraceMiddleware(req2, res2, () => {});

    assert.ok(req1.requestId);
    assert.ok(req2.requestId);
    assert.notEqual(req1.requestId, req2.requestId);
});

test("Response should contain X-Request-ID header", () => {
    const req = createMockRequest();
    const res = createMockResponse();

    requestTraceMiddleware(req, res, () => {});

    assert.equal(
        res.headers["X-Request-ID"],
        req.requestId
    );
});

test("Request completion should produce a trace log", () => {
    const req = createMockRequest();
    const res = createMockResponse();

    let loggedMessage;

    const originalLog = console.log;

    try {
        console.log = (message) => {
            loggedMessage = message;
        };

        requestTraceMiddleware(req, res, () => {});

        res.statusCode = 200;
        res.emit("finish");

    } finally {
        console.log = originalLog;
    }

    const logEntry = JSON.parse(loggedMessage);

    assert.equal(logEntry.level, "info");
    assert.equal(logEntry.message, "HTTP request completed");
    assert.equal(logEntry.requestId, req.requestId);
    assert.equal(logEntry.method, "GET");
    assert.equal(logEntry.path, "/api/health");
    assert.equal(logEntry.statusCode, 200);
    assert.ok(logEntry.durationMs >= 0);
});

test("Trace logs should not expose authorization headers or request body", () => {
    const req = createMockRequest();

    req.headers = {
        authorization: "Bearer secret-token"
    };

    req.body = {
        password: "secret-password"
    };

    const res = createMockResponse();

    let loggedMessage;
    const originalLog = console.log;

    try {
        console.log = (message) => {
            loggedMessage = message;
        };

        requestTraceMiddleware(req, res, () => {});

        res.emit("finish");

    } finally {
        console.log = originalLog;
    }

    assert.ok(loggedMessage);

    assert.equal(loggedMessage.includes("secret-token"), false);
    assert.equal(loggedMessage.includes("secret-password"), false);

    const logEntry = JSON.parse(loggedMessage);

    assert.equal(logEntry.requestId, req.requestId);
    assert.equal(logEntry.message, "HTTP request completed");
});
test("Request trace log should capture HTTP 500 status code", () => {
    const req = createMockRequest();
    const res = createMockResponse();

    let loggedMessage;
    const originalLog = console.log;

    try {
        console.log = (message) => {
            loggedMessage = message;
        };

        requestTraceMiddleware(req, res, () => {});

        res.statusCode = 500;
        res.emit("finish");

    } finally {
        console.log = originalLog;
    }

    assert.ok(loggedMessage);

    const logEntry = JSON.parse(loggedMessage);

    assert.equal(logEntry.statusCode, 500);
    assert.equal(logEntry.requestId, req.requestId);
    assert.equal(logEntry.message, "HTTP request completed");
});