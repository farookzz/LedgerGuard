
const express = require("express");

const router = express.Router();

// GET health-check API
router.get("/", (req, res) => {
    res.status(200).json({
        status: "OK",
        message: "LedgerGuard backend is healthy",
        timestamp: new Date().toISOString()
    });
});

module.exports = router;
