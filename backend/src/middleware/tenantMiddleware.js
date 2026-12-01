
const { getTenantDatabase } = require("../../../Database/config/tenantDatabase");

const tenantMiddleware = async (req, res, next) => {
    try {
        // Get tenant ID from the verified JWT payload
        const tenantId = req.user?.tenantId;

        if (!tenantId) {
            return res.status(403).json({
                success: false,
                message: "Tenant information is missing from token."
            });
        }

        // Resolve the tenant database
        const tenantContext = await getTenantDatabase(tenantId);

        // Attach tenant details to the request
        req.tenant = tenantContext.tenant;
        req.tenantDb = tenantContext.connection;
        req.models = tenantContext.models;

        next();

    } catch (error) {
        console.error(JSON.stringify({
            level: "error",
            message: "Tenant database resolution failed",
            timestamp: new Date().toISOString(),
            requestId: req.requestId || null,
            errorName: error.name || "Error"
        }));

        return res.status(403).json({
            success: false,
            message: "Tenant access denied."
        });
    }
};

module.exports = tenantMiddleware;
