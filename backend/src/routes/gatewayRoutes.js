const express = require("express");

const router = express.Router();

const healthRoutes = require("./healthRoutes");
const authRoutes = require("./authRoutes");
const billingMetricsRoutes = require("./billingMetricsRoutes");

// Health check
router.use("/health", healthRoutes);

// Authentication
router.use("/auth", authRoutes);

// Billing metrics
router.use("/billing/metrics", billingMetricsRoutes);

module.exports = router;
