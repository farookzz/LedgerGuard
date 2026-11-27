const { createClient } = require("redis");

const redisClient = createClient({
    username: process.env.REDIS_USERNAME,
    password: process.env.REDIS_PASSWORD,
    socket: {
        host: process.env.REDIS_HOST,
        port: Number(process.env.REDIS_PORT)
    }
});

redisClient.on("connect", () => {
    console.log("Connecting to Redis Cloud...");
});

redisClient.on("ready", () => {
    console.log("Redis connected successfully");
});

redisClient.on("error", (error) => {
    console.error("Redis error:", error.message);
});

redisClient.on("reconnecting", () => {
    console.log("Reconnecting to Redis Cloud...");
});

module.exports = redisClient;