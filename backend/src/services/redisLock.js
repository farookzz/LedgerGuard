const { randomUUID } = require("crypto");
const redisClient = require("../config/redis");

const DEFAULT_LOCK_TTL = 10000;

/**
 * Acquire a distributed lock.
 *
 * Returns:
 * - Unique token when lock is acquired.
 * - null when the lock is already held.
 */
const acquireLock = async (key, ttl = DEFAULT_LOCK_TTL) => {
    if (!key || typeof key !== "string") {
        throw new Error("A valid lock key is required");
    }

    if (!Number.isInteger(ttl) || ttl <= 0) {
        throw new Error("Lock TTL must be a positive integer");
    }

    if (!redisClient.isOpen) {
        throw new Error("Redis client is not connected");
    }

    const token = randomUUID();

    const result = await redisClient.set(key, token, {
        NX: true,
        PX: ttl
    });

    return result === "OK" ? token : null;
};

/**
 * Release a lock only when the supplied token owns it.
 */
const releaseLock = async (key, token) => {
    if (!key || typeof key !== "string" || !token) {
        return false;
    }

    if (!redisClient.isOpen) {
        throw new Error("Redis client is not connected");
    }

    const script = `
        if redis.call("GET", KEYS[1]) == ARGV[1] then
            return redis.call("DEL", KEYS[1])
        else
            return 0
        end
    `;

    const result = await redisClient.eval(script, {
        keys: [key],
        arguments: [token]
    });

    return result === 1;
};

module.exports = {
    acquireLock,
    releaseLock
};