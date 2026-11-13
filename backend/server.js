
require("dotenv").config();

const app = require("./src/app");
const redisClient = require("./src/config/redis");

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        // Connect to Redis
        await redisClient.connect();

        console.log("Redis connection established");

        // Start Express server
        app.listen(PORT, () => {
            console.log(`LedgerGuard server running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Failed to start server:", error);
        process.exit(1);
    }
}

startServer();