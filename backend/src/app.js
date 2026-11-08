
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const gatewayRoutes = require("./routes/gatewayRoutes");

const app = express();

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Routes
app.use("/api", gatewayRoutes);

module.exports = app;
