
const express = require("express");

const router = express.Router();

const healthRoutes = require("./healthRoutes");
const authRoutes = require("./authRoutes");

// Health check
router.use("/health", healthRoutes);

// Authentication
router.use("/auth", authRoutes);

module.exports = router;
