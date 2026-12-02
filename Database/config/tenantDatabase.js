
const { mongoose } = require("./database");

const tenantSchema = require("../models/Tenant").schema;

const Tenant = mongoose.connection.models.Tenant ||
    mongoose.connection.model("Tenant", tenantSchema);
const invoiceSchema = require("../models/Invoice");
const userSchema = require("../models/User");
const ledgerEntrySchema = require("../models/LedgerEntry");
const idempotencySchema = require("../models/Idempotency");

const getTenantDatabase = async (tenantId) => {
    if (!tenantId || typeof tenantId !== "string") {
        throw new Error("A valid tenant ID is required");
    }

    if (mongoose.connection.readyState !== 1) {
        throw new Error("Central database is not connected. Call connectDB() first.");
    }

    const tenant = await Tenant.findOne({ tenantId: tenantId.trim() });

    if (!tenant) {
        throw new Error("Tenant not found");
    }

    if (tenant.status !== "active") {
        throw new Error("Tenant is not active");
    }

    if (!/^[A-Za-z0-9_-]+$/.test(tenant.databaseName)) {
        throw new Error("Invalid tenant database name");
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
