const express = require("express");

const router = express.Router();

const healthRoutes = require("./healthRoutes");
const authRoutes = require("./authRoutes");
const billingRoutes = require("./billingRoutes");

// Health check
router.use("/health", healthRoutes);

// Authentication
router.use("/auth", authRoutes);

// Billing and idempotent ledger operations
router.use("/billing", billingRoutes);

module.exports = router;
