const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");

const {
    getInvoiceAnalytics,
    getLedgerAnalytics
} = require("../../../Database/utils/analytics");

const router = express.Router();

// GET /api/analytics/invoices
router.get("/invoices", authMiddleware, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;

        if (!tenantId) {
            return res.status(403).json({
                success: false,
                message: "Tenant information is missing."
            });
        }

        const analytics = await getInvoiceAnalytics(tenantId);

        return res.status(200).json({
            success: true,
            data: analytics
        });
    } catch (error) {
        console.error("Invoice analytics error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve invoice analytics."
        });
    }
});

// GET /api/analytics/ledger
router.get("/ledger", authMiddleware, async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;

        if (!tenantId) {
            return res.status(403).json({
                success: false,
                message: "Tenant information is missing."
            });
        }

        const analytics = await getLedgerAnalytics(tenantId);

        return res.status(200).json({
            success: true,
            data: analytics
        });
    } catch (error) {
        console.error("Ledger analytics error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve ledger analytics."
        });
    }
});

module.exports = router;
