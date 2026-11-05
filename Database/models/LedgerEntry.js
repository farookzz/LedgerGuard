
const mongoose = require("mongoose");

const ledgerEntrySchema = new mongoose.Schema(
    {
        entryId: {
            type: String,
            required: true,
            trim: true
        },
        tenantId: {
            type: String,
            required: true,
            index: true
        },
        invoiceId: {
            type: String,
            default: null
        },
        entryType: {
            type: String,
            enum: ["debit", "credit"],
            required: true
        },
        amount: {
            type: mongoose.Schema.Types.Decimal128,
            required: true
        },
        currency: {
            type: String,
            default: "INR"
        },
        description: {
            type: String,
            trim: true
        },
        status: {
            type: String,
            enum: ["pending", "completed", "reversed"],
            default: "completed"
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

ledgerEntrySchema.index(
    { tenantId: 1, entryId: 1 },
    { unique: true }
);

module.exports = mongoose.model("LedgerEntry", ledgerEntrySchema);
