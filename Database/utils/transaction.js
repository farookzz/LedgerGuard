const { getTenantDatabase } = require("../config/tenantDatabase");

const executeTransaction = async (tenantId, callback) => {
    if (typeof callback !== "function") {
        throw new Error("A transaction callback is required");
    }

    const tenantContext = await getTenantDatabase(tenantId);
    const session = await tenantContext.connection.startSession();

    try {
        session.startTransaction();

        const result = await callback({
            session,
            models: tenantContext.models,
            tenant: tenantContext.tenant,
            connection: tenantContext.connection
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