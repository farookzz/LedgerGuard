
const { verifyToken } = require("../utils/jwt");

const authMiddleware = (req, res, next) => {
    const authHeader = req.headers.authorization;

    // Validate Bearer token format
    if (typeof authHeader !== "string") {
        return res.status(401).json({
            success: false,
            message: "Access denied. No token provided."
        });
    }

    const tokenMatch = authHeader.match(/^Bearer\s+(\S+)$/i);

    if (!tokenMatch) {
        return res.status(401).json({
            success: false,
            message: "Invalid authorization header."
        });
    }

    try {
        const token = tokenMatch[1];

        // Verify JWT using the existing JWT utility
        const decoded = verifyToken(token);

        req.user = decoded;

        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token."
        });
    }
};

module.exports = authMiddleware;
