const { connectDB, mongoose } = require("./config/database");

const run = async () => {
    try {
        await connectDB();

        const Tenant = mongoose.connection.models.Tenant ||
            mongoose.connection.model(
                "Tenant",
                require("./models/Tenant").schema
            );

        const tenantId = "LG_LOGIN_TEST";

        let tenant = await Tenant.findOne({ tenantId });

        if (!tenant) {
            tenant = await Tenant.create({
                tenantId,
                name: "LedgerGuard Login Test",
                databaseName: "ledgerguard_login_test",
                status: "active"
            });

            console.log("Login test tenant created");
        } else {
            console.log("Login test tenant already exists");
        }

        console.log("Tenant ID:", tenant.tenantId);
        console.log("Database:", tenant.databaseName);
        console.log("Status:", tenant.status);

    } catch (error) {
        console.error("Tenant creation failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

run();
