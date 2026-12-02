
const { connectDB, mongoose } = require("./config/database");
const { getTenantDatabase } = require("./config/tenantDatabase");

const runTest = async () => {
    const uniqueId = Date.now().toString();

    const tenantAId = `LG11_A_${uniqueId}`;
    const tenantBId = `LG11_B_${uniqueId}`;

    const databaseA = `ledgerguard_lg11_a_${uniqueId}`;
    const databaseB = `ledgerguard_lg11_b_${uniqueId}`;

    const testUserId = `TEST_USER_${uniqueId}`;

    let Tenant;
    let tenantA;
    let tenantB;

    try {
        await connectDB();

        Tenant = mongoose.connection.models.Tenant ||
            mongoose.connection.model(
                "Tenant",
                require("./models/Tenant").schema
            );

        await Tenant.create([
            {
                tenantId: tenantAId,
                name: "LG11 Test Tenant A",
                databaseName: databaseA,
                status: "active"
            },
            {
                tenantId: tenantBId,
                name: "LG11 Test Tenant B",
                databaseName: databaseB,
                status: "active"
            }
        ]);

        console.log("Two temporary tenants created");

        tenantA = await getTenantDatabase(tenantAId);
        tenantB = await getTenantDatabase(tenantBId);

        await tenantA.models.User.create({
            userId: testUserId,
            tenantId: tenantAId,
            name: "Isolation Test User",
            email: `test_${uniqueId}@example.com`,
            passwordHash: "test-only-password-hash"
        });

        console.log("Test user created in Tenant A");

        const userInA = await tenantA.models.User.findOne({
            userId: testUserId
        });

        const userInB = await tenantB.models.User.findOne({
            userId: testUserId
        });

        if (!userInA) {
            throw new Error("Tenant A cannot access its own test user");
        }

        if (userInB) {
            throw new Error("Tenant B accessed Tenant A data");
        }

        console.log("Tenant A can access its own data");
        console.log("Tenant B cannot access Tenant A data");
        console.log("Tenant data isolation test passed");

    } catch (error) {
        console.error("Tenant isolation test failed:", error.message);
        process.exitCode = 1;

    } finally {
        try {
            if (tenantA) {
                await tenantA.models.User.deleteMany({
                    userId: testUserId
                });
            }

            if (tenantB) {
                await tenantB.models.User.deleteMany({
                    userId: testUserId
                });
            }

            if (Tenant) {
                await Tenant.deleteMany({
                    tenantId: { $in: [tenantAId, tenantBId] }
                });

                console.log("Temporary tenant records cleaned up");
            }
        } catch (cleanupError) {
            console.error("Cleanup failed:", cleanupError.message);
            process.exitCode = 1;
        }

        await mongoose.disconnect();
    }
};

runTest();
