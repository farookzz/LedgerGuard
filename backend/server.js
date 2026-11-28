
require("dotenv").config();

const app = require("./src/app");
const redisClient = require("./src/config/redis");
const { connectDB } = require("../Database/config/database");

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        // 1. Connect to MongoDB
        await connectDB();
        console.log("MongoDB connection established");

        // 2. Connect to Redis
        if (!redisClient.isOpen) {
            await redisClient.connect();
        }
        console.log("Redis connection established");

        // 3. Start Express server
        app.listen(PORT, () => {
            console.log(`LedgerGuard server running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Failed to start server:", error.message);
        process.exit(1);
    }
}

startServer();
