const { connectDB, mongoose } = require("./config/database");

const testConnection = async () => {
    try {
        await connectDB();
        console.log("LedgerGuard database connection test successful!");
    } catch (error) {
        console.error(error.message);
    } finally {
        await mongoose.disconnect();
        process.exit(0);
    }
};

testConnection();
