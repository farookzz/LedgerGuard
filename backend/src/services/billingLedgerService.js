
const crypto = require("crypto");
const mongoose = require("mongoose");

// Validate tenant ID
const validateTenantId = (tenantId) => {
    if (typeof tenantId !== "string" || !tenantId.trim()) {
        throw new Error("A valid tenant ID is required");
    }

    return tenantId.trim();
};

// Validate entry type
const validateEntryType = (entryType) => {
    if (!["debit", "credit"].includes(entryType)) {
        throw new Error("Entry type must be debit or credit");
    }
};


// Validate amount without JavaScript floating-point conversion
const validateAmount = (amount) => {
    if (typeof amount !== "string" && typeof amount !== "number") {
        throw new Error("Amount must be a valid positive number");
    }

    // Decimal amounts must be provided as strings to preserve precision.
    // Numeric inputs are accepted only when they are safe integers.
    if (typeof amount === "number" && !Number.isSafeInteger(amount)) {
        throw new Error(
            "Decimal amounts must be provided as strings to preserve precision"
        );
    }

    const amountString = String(amount);

    if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amountString)) {
        throw new Error("Amount must be a valid positive number");
    }

    // Reject zero without converting to JavaScript Number.
    const significantDigits = amountString
        .replace(".", "")
        .replace(/^0+/, "");

    if (!significantDigits) {
        throw new Error("Amount must be greater than zero");
    }

    // MongoDB Decimal128 supports up to 34 significant decimal digits.
    if (significantDigits.length > 34) {
        throw new Error("Amount exceeds Decimal128 precision (34 digits)");
    }

    try {
        return mongoose.Types.Decimal128.fromString(amountString);
    } catch {
        throw new Error("Invalid amount precision or format");
    }
};

// Validate MongoDB session
const validateSession = (session) => {
    if (!session || typeof session.inTransaction !== "function") {
        throw new Error("A valid MongoDB session is required");
    }

    if (!session.inTransaction()) {
        throw new Error("An active MongoDB transaction is required");
    }
};
// Create a debit or credit ledger entry
const createLedgerEntry = async ({
    LedgerEntry,
    tenantId,
    invoiceId = null,
    entryType,
    amount,
    currency = "INR",
    description = "",
    session
}) => {
    if (!LedgerEntry) {
        throw new Error("LedgerEntry model is required");
    }

    validateSession(session);

    const validTenantId = validateTenantId(tenantId);

    validateEntryType(entryType);

    const validAmount = validateAmount(amount);

    if (typeof currency !== "string" ||
        !/^[A-Za-z]{3}$/.test(currency.trim())) {
        throw new Error("A valid three-letter currency code is required");
    }

    if (invoiceId !== null &&
        (typeof invoiceId !== "string" || !invoiceId.trim())) {
        throw new Error("Invoice ID must be a non-empty string");
    }

    if (typeof description !== "string") {
        throw new Error("Description must be a string");
    }

    const ledgerEntry = new LedgerEntry({
        entryId: crypto.randomUUID(),
        tenantId: validTenantId,
        invoiceId: invoiceId ? invoiceId.trim() : null,
        entryType,
        amount: validAmount,
        currency: currency.trim().toUpperCase(),
        description: description.trim(),
        status: "completed"
    });

    try {
        return await ledgerEntry.save({ session });
    } catch (error) {
        if (error.code === 11000) {
            const duplicateError = new Error(
                "A ledger entry with this ID already exists"
            );
            duplicateError.code = "DUPLICATE_LEDGER_ENTRY";
            throw duplicateError;
        }

        throw error;
    }
};

// Retrieve a ledger entry by ID
const getLedgerEntryById = async ({
    LedgerEntry,
    tenantId,
    entryId,
    session
}) => {
    if (!LedgerEntry) {
        throw new Error("LedgerEntry model is required");
    }

    const validTenantId = validateTenantId(tenantId);

    if (typeof entryId !== "string" || !entryId.trim()) {
        throw new Error("A valid entry ID is required");
    }

    let query = LedgerEntry.findOne({
        tenantId: validTenantId,
        entryId: entryId.trim()
    });

    if (session) {
        query = query.session(session);
    }

    return query.exec();
};

// Retrieve ledger entries for a tenant
const getTenantLedgerEntries = async ({
    LedgerEntry,
    tenantId,
    entryType,
    status,
    invoiceId,
    limit = 50,
    skip = 0,
    session
}) => {
    if (!LedgerEntry) {
        throw new Error("LedgerEntry model is required");
    }

    const validTenantId = validateTenantId(tenantId);

    const filter = {
        tenantId: validTenantId
    };

    if (entryType !== undefined) {
        validateEntryType(entryType);
        filter.entryType = entryType;
    }

    if (status !== undefined) {
        if (!["pending", "completed", "reversed"].includes(status)) {
            throw new Error("Invalid ledger entry status");
        }

        filter.status = status;
    }

    if (invoiceId !== undefined) {
        if (typeof invoiceId !== "string" || !invoiceId.trim()) {
            throw new Error("A valid invoice ID is required");
        }

        filter.invoiceId = invoiceId.trim();
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new Error("Limit must be between 1 and 100");
    }

    if (!Number.isInteger(skip) || skip < 0) {
        throw new Error("Skip must be a non-negative integer");
    }

    let query = LedgerEntry.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

    if (session) {
        query = query.session(session);
    }

    return query.exec();
};

module.exports = {
    createLedgerEntry,
    getLedgerEntryById,
    getTenantLedgerEntries
};
