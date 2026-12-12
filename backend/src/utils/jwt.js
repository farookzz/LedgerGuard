
const jwt = require("jsonwebtoken");

// Generate JWT token
const generateToken = (payload) => {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET is not configured");
    }

    return jwt.sign(payload, process.env.JWT_SECRET, {
        algorithm: "HS256",
        expiresIn: process.env.JWT_EXPIRES_IN || "1h"
    });
};

// Verify JWT token
const verifyToken = (token) => {
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET is not configured");
    }

    return jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ["HS256"]
    });
};

module.exports = {
    generateToken,
    verifyToken
};
