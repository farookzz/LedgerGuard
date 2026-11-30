const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const http = require("node:http");
const Module = require("node:module");

// Mock authentication middleware for route testing
const authPath = require.resolve("../src/middleware/authMiddleware");
const tenantPath = require.resolve("../src/middleware/tenantMiddleware");
const routePath = require.resolve("../src/routes/billingMetricsRoutes");

const originalAuth = require.cache[authPath];
const originalTenant = require.cache[tenantPath];

const authModule = new Module(authPath);
authModule.filename = authPath;
authModule.loaded = true;
authModule.exports = (req, res, next) => {
    if (req.headers.authorization !== "Bearer test-token") {
        return res.status(401).json({
            success: false,
            message: "Unauthorized"
        });
    }

    req.user = { tenantId: "tenant-route-test" };
    next();
};

const tenantModule = new Module(tenantPath);
tenantModule.filename = tenantPath;
tenantModule.loaded = true;
tenantModule.exports = (req, res, next) => {
    const createModel = () => ({
        aggregate: async () => []
    });

    req.models = {
        Invoice: createModel(),
        LedgerEntry: createModel()
    };

    next();
};

// Inject mocked middleware before loading the route
require.cache[authPath] = authModule;
require.cache[tenantPath] = tenantModule;

delete require.cache[routePath];

const billingMetricsRoutes = require("../src/routes/billingMetricsRoutes");

// Restore the original module cache entries
if (originalAuth) {
    require.cache[authPath] = originalAuth;
} else {
    delete require.cache[authPath];
}

if (originalTenant) {
    require.cache[tenantPath] = originalTenant;
} else {
    delete require.cache[tenantPath];
}

const app = express();
app.use("/api/billing/metrics", billingMetricsRoutes);

const server = http.createServer(app);

let baseUrl;

test.before(async () => {
    await new Promise((resolve) => {
        server.listen(0, "127.0.0.1", resolve);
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

// Test 1: Successful metrics response
test("returns billing metrics for an authenticated tenant", async () => {
    const response = await fetch(`${baseUrl}/api/billing/metrics`, {
        headers: {
            Authorization: "Bearer test-token"
        }
    });

    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.tenantId, "tenant-route-test");
});

// Test 2: Rejects missing authentication
test("rejects requests without an authentication token", async () => {
    const response = await fetch(`${baseUrl}/api/billing/metrics`);

    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.success, false);
});

// Test 3: Rejects invalid start date
test("returns 400 for an invalid start date", async () => {
    const response = await fetch(
        `${baseUrl}/api/billing/metrics?startDate=invalid-date`,
        {
            headers: {
                Authorization: "Bearer test-token"
            }
        }
    );

    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.message, "Invalid start date");
});

// Test 4: Rejects unsupported granularity
test("returns 400 for unsupported granularity", async () => {
    const response = await fetch(
        `${baseUrl}/api/billing/metrics?granularity=year`,
        {
            headers: {
                Authorization: "Bearer test-token"
            }
        }
    );

    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.message, "Granularity must be day or month");
});

// Test 5: Uses tenant ID from authenticated context
test("does not use a tenant ID supplied in query parameters", async () => {
    const response = await fetch(
        `${baseUrl}/api/billing/metrics?tenantId=another-tenant`,
        {
            headers: {
                Authorization: "Bearer test-token"
            }
        }
    );

    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.data.tenantId, "tenant-route-test");
});
