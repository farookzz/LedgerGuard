require("dotenv").config();

const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("crypto");
const { setTimeout: delay } = require("node:timers/promises");

const redisEnabled = process.env.RUN_REDIS_INTEGRATION === "true";

describe("Redis lock integration tests", { skip: !redisEnabled }, () => {
    const redisClient = require("../src/config/redis");
    const { acquireLock, releaseLock } = require("../src/services/redisLock");

    before(async () => {
        if (!redisClient.isOpen) {
            await redisClient.connect();
        }
    });

    after(async () => {
        if (redisClient.isOpen) {
            await redisClient.quit();
        }
    });

    test("First lock acquisition should succeed", async () => {
        const key = `lock:test:${randomUUID()}`;
        const token = await acquireLock(key);

        assert.ok(token);
        await releaseLock(key, token);
    });

    test("Second acquisition of the same lock should fail", async () => {
        const key = `lock:test:${randomUUID()}`;
        const token1 = await acquireLock(key);
        const token2 = await acquireLock(key);

        assert.ok(token1);
        assert.equal(token2, null);
        await releaseLock(key, token1);
    });

    test("Wrong token should not release the lock", async () => {
        const key = `lock:test:${randomUUID()}`;
        const token = await acquireLock(key);
        const released = await releaseLock(key, "wrong-token");

        assert.equal(released, false);
        await releaseLock(key, token);
    });

    test("Correct token should release the lock", async () => {
        const key = `lock:test:${randomUUID()}`;
        const token = await acquireLock(key);
        const released = await releaseLock(key, token);

        assert.equal(released, true);
    });

    test("Expired lock should allow a new acquisition", async () => {
        const key = `lock:test:${randomUUID()}`;
        const token1 = await acquireLock(key, 200);

        await delay(300);

        const token2 = await acquireLock(key);

        assert.ok(token1);
        assert.ok(token2);
        await releaseLock(key, token2);
    });

    test("Only one simultaneous acquisition should succeed", async () => {
        const key = `lock:test:${randomUUID()}`;

        const results = await Promise.all([
            acquireLock(key),
            acquireLock(key)
        ]);

        const successfulLocks = results.filter(token => token !== null);

        assert.equal(successfulLocks.length, 1);
        await releaseLock(key, successfulLocks[0]);
    });
});
