const { getTenantDatabase } = require("../config/tenantDatabase");

const executeTransaction = async (tenantId, callback) => {
    if (typeof callback !== "function") {
        throw new Error("A transaction callback is required");
    }

    const tenantContext = await getTenantDatabase(tenantId);
    const { connection, models, tenant } = tenantContext;

    await Promise.all([
        models.Invoice.init(),
        models.LedgerEntry.init(),
        models.Idempotency.init()
    ]);

    const session = await connection.startSession();

    try {
        session.startTransaction();

        const result = await callback({
            session,
            models,
            tenant,
            connection
        });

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