
const express = require("express");
const bcrypt = require("bcrypt");

const authMiddleware = require("../middleware/authMiddleware");
const tenantMiddleware = require("../middleware/tenantMiddleware");

const {
    getTenantDatabase
} = require("../../../Database/config/tenantDatabase");

const {
    generateToken
} = require("../utils/jwt");

const router = express.Router();

// LOGIN API
router.post("/login", async (req, res) => {
    try {
        const { tenantId, email, password } = req.body;

        if (!tenantId || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Tenant ID, email and password are required"
            });
        }

        const { models } = await getTenantDatabase(tenantId);

        const user = await models.User
            .findOne({
                email: email.trim().toLowerCase()
            })
            .select("+passwordHash");

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const isPasswordValid = await bcrypt.compare(
            password,
            user.passwordHash
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const token = generateToken({
            userId: user.userId,
            tenantId: user.tenantId,
            role: user.role
        });

        return res.status(200).json({
            success: true,
            message: "Login successful",
            token,
            user: {
                userId: user.userId,
                name: user.name,
                email: user.email,
                tenantId: user.tenantId,
                role: user.role
            }
        });

    } catch (error) {
        console.error("Login error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Login failed"
        });
    }
});

// GET AUTHENTICATED USER + TENANT DETAILS
router.get(
    "/me",
    authMiddleware,
    tenantMiddleware,
    (req, res) => {
        return res.status(200).json({
            success: true,
            message: "Authenticated user and tenant details",
            user: req.user,
            tenant: {
                tenantId: req.tenant.tenantId,
                databaseName: req.tenant.databaseName,
                status: req.tenant.status
            }
        });
    }
);

module.exports = router;
