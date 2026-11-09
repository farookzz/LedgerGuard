const { connectDB, mongoose } = require("./config/database");
const { getTenantDatabase } = require("./config/tenantDatabase");

const runTest = async () => {
    const tenantId = `LG11_TEST_${Date.now()}`;
    const databaseName = `ledgerguard_lg11_test_${Date.now()}`;

    let Tenant;

    try {
        await connectDB();

        Tenant = mongoose.connection.models.Tenant ||
            mongoose.connection.model(
                "Tenant",
                require("./models/Tenant").schema
            );

        await Tenant.create({
            tenantId,
            name: "LG11 Test Tenant",
            databaseName,
            status: "inactive"
        });

        console.log("Temporary tenant created");

        try {
    await getTenantDatabase(tenantId);
    throw new Error("Test failed: inactive tenant was allowed");
} catch (error) {
    if (error.message !== "Tenant is not active") {
        throw error;
    }

    console.log("Inactive tenant correctly rejected");
}
    } catch (error) {
        console.error("Tenant switching test failed:", error.message);
        process.exitCode = 1;
    } finally {
        if (Tenant) {
            await Tenant.deleteOne({ tenantId });
            console.log("Temporary tenant record cleaned up");
        }

        await mongoose.disconnect();
    }
};

runTest();
