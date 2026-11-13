const { createClient } = require("redis");

const redisClient = createClient({
    socket: {
        host: process.env.REDIS_HOST || "127.0.0.1",
        port: Number(process.env.REDIS_PORT) || 6379
    },
    password: process.env.REDIS_PASSWORD || undefined
});

// Redis event listeners
redisClient.on("connect", () => {
    console.log("Connecting to Redis...");
});

redisClient.on("ready", () => {
    console.log("Redis connected successfully");
});

redisClient.on("error", (error) => {
    console.error("Redis error:", error);
});

redisClient.on("reconnecting", () => {
    console.log("Reconnecting to Redis...");
});

module.exports = redisClient;