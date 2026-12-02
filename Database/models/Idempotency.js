
const mongoose = require("mongoose");

const idempotencySchema = new mongoose.Schema(
    {
        tenantId: {
            type: String,
            required: true,
            trim: true
        },

        idempotencyKey: {
            type: String,
            required: true,
            trim: true
        },

        requestHash: {
            type: String,
            required: true,
            trim: true
        },

        status: {
            type: String,
            enum: ["processing", "completed", "failed"],
            default: "processing"
        },

        transactionId: {
            type: String,
            default: null
        },

        response: {
            type: mongoose.Schema.Types.Mixed,
            default: undefined
        },

        completedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

// Prevent duplicate idempotency keys for the same tenant.
idempotencySchema.index(
    { tenantId: 1, idempotencyKey: 1 },
    { unique: true }
);

module.exports = idempotencySchema;
