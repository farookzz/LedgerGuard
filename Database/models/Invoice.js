const mongoose = require("mongoose");

const invoiceSchema = new mongoose.Schema(
    {
        invoiceId: {
            type: String,
            required: true,
            trim: true
        },
        tenantId: {
            type: String,
            required: true,
            index: true
        },
        customerName: {
            type: String,
            required: true,
            trim: true
        },
        amount: {
            type: Number,
            required: true,
            min: 0
        },
        currency: {
            type: String,
            default: "INR"
        },
        status: {
            type: String,
            enum: ["draft", "pending", "paid", "overdue", "cancelled"],
            default: "draft"
        },
        dueDate: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

invoiceSchema.index({ tenantId: 1, invoiceId: 1 }, { unique: true });

module.exports = mongoose.model("Invoice", invoiceSchema);
