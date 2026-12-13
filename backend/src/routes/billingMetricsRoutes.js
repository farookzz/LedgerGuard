const express = require("express");

const authMiddleware = require("../middleware/authMiddleware");
const tenantMiddleware = require("../middleware/tenantMiddleware");
const {
    getBillingMetrics
} = require("../services/billingMetricsService");

const router = express.Router();

// GET /api/billing/metrics
router.get(
    "/",
    authMiddleware,
    tenantMiddleware,
    async (req, res) => {
        try {
            const {
                startDate,
                endDate,
                granularity = "day"
            } = req.query;

            const metrics = await getBillingMetrics({
                Invoice: req.models.Invoice,
                LedgerEntry: req.models.LedgerEntry,
                tenantId: req.user.tenantId,
                startDate,
                endDate,
                granularity
            });

            return res.status(200).json({
                success: true,
                data: metrics
            });

        } catch (error) {
            const validationErrors = [
                "Invalid start date",
                "Invalid end date",
                "Start date must be before end date",
                "Granularity must be day or month"
            ];

            const isValidationError =
                validationErrors.includes(error.message);

            console.error("Billing metrics error:", error.message);

            return res.status(isValidationError ? 400 : 500).json({
                success: false,
                message: isValidationError
                    ? error.message
                    : "Unable to retrieve billing metrics."
            });
        }
    }
);

module.exports = router;
