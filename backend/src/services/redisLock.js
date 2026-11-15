const { randomUUID } = require("crypto");
const redisClient = require("../config/redis");

// Acquire a Redis lock
async function acquireLock(lockKey, ttl = 10000) {

    const lockToken = randomUUID();

    const result = await redisClient.set(
        lockKey,
        lockToken,
        {
            NX: true,
            PX: ttl
        }
    );

    if (result === "OK") {
        console.log("Lock acquired:", lockKey);

        return lockToken;
    }

    console.log("Lock already held:", lockKey);

    return null;
}

// Release a Redis lock safely
async function releaseLock(lockKey, lockToken) {

    const script = `
        if redis.call("GET", KEYS[1]) == ARGV[1] then
            return redis.call("DEL", KEYS[1])
        else
            return 0
        end
    `;

    const result = await redisClient.eval(script, {
        keys: [lockKey],
        arguments: [lockToken]
    });

    if (result === 1) {
        console.log("Lock released:", lockKey);
        return true;
    }

    console.log("Lock not released: ownership mismatch or expired");
    return false;
}

module.exports = {
    acquireLock,
    releaseLock
};