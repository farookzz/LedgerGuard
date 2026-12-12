
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const gatewayRoutes = require("./routes/gatewayRoutes");
const requestTraceMiddleware = require("./middleware/requestTraceMiddleware");

const app = express();

// Security headers
app.use(helmet());

// CORS
app.use(cors());

// Request tracing and logging (before body parsing)
app.use(requestTraceMiddleware);

// Request parsing
app.use(express.json());

// API routes
app.use("/api", gatewayRoutes);

module.exports = app;
