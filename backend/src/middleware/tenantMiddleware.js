const tenantDatabase = require("../../../Database/config/tenantDatabase");

const tenantMiddleware = async (req, res, next) => {
    const tenantId = req.user?.tenantId;

    if (!tenantId) {
        return res.status(403).json({
            success: false,
            message: "Tenant information is missing from token."
        });
    }

    try {
        const tenantContext = await tenantDatabase.getTenantDatabase(tenantId);

        req.tenant = tenantContext.tenant;
        req.tenantDb = tenantContext.connection;
        req.models = tenantContext.models;

        return next();
    } catch (error) {
        const isDatabaseError = error.code === "DATABASE_UNAVAILABLE";
        const isTenantAccessError = error.code === "TENANT_ACCESS_DENIED";

        console.error(JSON.stringify({
            level: "error",
            message: isDatabaseError
                ? "Tenant database unavailable"
                : isTenantAccessError
                    ? "Tenant access denied"
                    : "Tenant resolution failed",
            timestamp: new Date().toISOString(),
            requestId: req.requestId || null,
            errorName: error.name || "Error",
            errorCode: error.code || "UNKNOWN"
        }));

        if (isDatabaseError) {
            return res.status(503).json({
                success: false,
                message: "Tenant service temporarily unavailable."
            });
        }

        if (isTenantAccessError) {
            return res.status(403).json({
                success: false,
                message: "Tenant access denied."
            });
        }

        return res.status(500).json({
            success: false,
            message: "Unable to resolve tenant context."
        });
    }
};

module.exports = tenantMiddleware;
