const { getTenantDatabase } = require("../config/tenantDatabase");

const executeTransaction = async (tenantId, callback) => {
    if (typeof callback !== "function") {
        throw new Error("A valid transaction callback is required");
    }

    const { connection, models } = await getTenantDatabase(tenantId);

await Promise.all([
    models.Invoice.init(),
    models.LedgerEntry.init(),
    models.Idempotency.init()
]);
    const session = await connection.startSession();

    try {
        session.startTransaction();

        const result = await callback({ session, models });

        await session.commitTransaction();

        return result;
    } catch (error) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }

        throw error;
    } finally {
        await session.endSession();
    }
};

module.exports = { executeTransaction };