const { mongoose } = require("./database");

const tenantSchema = require("../models/Tenant").schema;

const Tenant = mongoose.connection.models.Tenant ||
    mongoose.connection.model("Tenant", tenantSchema);

const invoiceSchema = require("../models/Invoice");
const userSchema = require("../models/User");
const ledgerEntrySchema = require("../models/LedgerEntry");
const idempotencySchema = require("../models/Idempotency");

const createTenantAccessError = (message) => {
    const error = new Error(message);
    error.code = "TENANT_ACCESS_DENIED";
    return error;
};

const createDatabaseUnavailableError = (message) => {
    const error = new Error(message);
    error.code = "DATABASE_UNAVAILABLE";
    return error;
};

const getTenantDatabase = async (tenantId) => {
    if (!tenantId || typeof tenantId !== "string") {
        throw createTenantAccessError("A valid tenant ID is required");
    }

    if (mongoose.connection.readyState !== 1) {
        throw createDatabaseUnavailableError(
            "Central database is not connected"
        );
    }

    let tenant;

    try {
        tenant = await Tenant.findOne({ tenantId: tenantId.trim() });
    } catch (error) {
        throw createDatabaseUnavailableError(
            "Tenant database lookup failed"
        );
    }

    if (!tenant) {
        throw createTenantAccessError("Tenant not found");
    }

    if (tenant.status !== "active") {
        throw createTenantAccessError("Tenant is not active");
    }

    if (!/^[A-Za-z0-9_-]+$/.test(tenant.databaseName)) {
        throw createTenantAccessError("Invalid tenant database name");
    }

    const tenantConnection = mongoose.connection.useDb(
        tenant.databaseName,
        { useCache: true }
    );

       const models = {
        Invoice: tenantConnection.models.Invoice ||
            tenantConnection.model("Invoice", invoiceSchema),

        User: tenantConnection.models.User ||
            tenantConnection.model("User", userSchema),

        LedgerEntry: tenantConnection.models.LedgerEntry ||
            tenantConnection.model("LedgerEntry", ledgerEntrySchema),

        Idempotency: tenantConnection.models.Idempotency ||
            tenantConnection.model("Idempotency", idempotencySchema)
    };

    return {
        tenant,
        connection: tenantConnection,
        models
    };
};

module.exports = { getTenantDatabase };
