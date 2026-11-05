const { connectDB, mongoose } = require("./config/database");

const testConnection = async () => {
    try {
        await connectDB();
        console.log("LedgerGuard database connection test successful!");
    } catch (error) {
        console.error("LedgerGuard database connection test failed:", error.message);
        process.exitCode = 1;
    } finally {
        try {
            await mongoose.disconnect();
        } catch (disconnectError) {
            console.error("MongoDB disconnection failed:", disconnectError.message);
            process.exitCode = 1;
        }
    }
};

testConnection();