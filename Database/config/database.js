const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config({
    path: path.resolve(__dirname, "../.env")
});

const connectDB = async () => {
    try {
        const uri = process.env.MONGODB_URI;
        const dbName = process.env.CONTROL_DB_NAME;

        if (!uri || !dbName) {
            throw new Error("MongoDB environment variables are missing");
        }

        await mongoose.connect(uri, {
            dbName,
            serverSelectionTimeoutMS: 10000
        });

        console.log("MongoDB connected successfully");
        console.log("Database:", dbName);

        return mongoose.connection;
    } catch (error) {
        console.error("MongoDB connection failed:", error.message);
        throw error;
    }
};

module.exports = { connectDB, mongoose };
