
const getBillingMetrics = async ({
    Invoice,
    LedgerEntry,
    tenantId,
    startDate,
    endDate,
    granularity = "day"
}) => {
    // Validate tenant ID
    if (!tenantId || typeof tenantId !== "string" || !tenantId.trim()) {
        throw new Error("A valid tenant ID is required");
    }

    // Validate models
    if (!Invoice || typeof Invoice.aggregate !== "function") {
        throw new Error("A valid Invoice model is required");
    }

    if (!LedgerEntry || typeof LedgerEntry.aggregate !== "function") {
        throw new Error("A valid LedgerEntry model is required");
    }

    // Strict date parsing and validation
    const parseDate = (value, fieldName) => {
        if (typeof value === "string") {
            const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

            if (dateOnlyPattern.test(value)) {
                const [year, month, day] = value.split("-").map(Number);
                const parsed = new Date(Date.UTC(year, month - 1, day));

                if (
                    parsed.getUTCFullYear() !== year ||
                    parsed.getUTCMonth() !== month - 1 ||
                    parsed.getUTCDate() !== day
                ) {
                    throw new Error(`Invalid ${fieldName}`);
                }

                return parsed;
            }
        }

        const parsed = new Date(value);

        if (Number.isNaN(parsed.getTime())) {
            throw new Error(`Invalid ${fieldName}`);
        }

        return parsed;
    };

    // Build date filter
    const dateFilter = {};

    if (startDate !== undefined) {
        dateFilter.$gte = parseDate(startDate, "start date");
    }

    if (endDate !== undefined) {
        const end = parseDate(endDate, "end date");

        // Make date-only end dates inclusive
        if (
            typeof endDate === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(endDate)
        ) {
            end.setUTCDate(end.getUTCDate() + 1);
        }

        dateFilter.$lt = end;
    }

    // Validate date range
    if (
        dateFilter.$gte &&
        dateFilter.$lt &&
        dateFilter.$gte >= dateFilter.$lt
    ) {
        throw new Error("Start date must be before end date");
    }

    // Validate granularity
    if (!["day", "month"].includes(granularity)) {
        throw new Error("Granularity must be day or month");
    }

    // Tenant match
    const match = {
        tenantId: tenantId.trim()
    };

    if (Object.keys(dateFilter).length > 0) {
        match.createdAt = dateFilter;
    }

    const dateFormat =
        granularity === "month" ? "%Y-%m" : "%Y-%m-%d";

    // Invoice summary
    const invoiceSummary = await Invoice.aggregate([
        { $match: match },
        {
            $group: {
                _id: {
                    currency: "$currency",
                    status: "$status"
                },
                count: { $sum: 1 },
                amount: { $sum: "$amount" }
            }
        },
        { $sort: { "_id.currency": 1, "_id.status": 1 } }
    ]);

    // Ledger summary
    const ledgerSummary = await LedgerEntry.aggregate([
        { $match: match },
        {
            $group: {
                _id: {
                    currency: "$currency",
                    entryType: "$entryType",
                    status: "$status"
                },
                count: { $sum: 1 },
                amount: { $sum: "$amount" }
            }
        },
        {
            $sort: {
                "_id.currency": 1,
                "_id.entryType": 1,
                "_id.status": 1
            }
        }
    ]);

    // Invoice history
    const invoiceHistory = await Invoice.aggregate([
        { $match: match },
        {
            $group: {
                _id: {
                    currency: "$currency",
                    period: {
                        $dateToString: {
                            format: dateFormat,
                            date: "$createdAt",
                            timezone: "UTC"
                        }
                    }
                },
                count: { $sum: 1 },
                amount: { $sum: "$amount" }
            }
        },
        { $sort: { "_id.period": 1, "_id.currency": 1 } }
    ]);

    // Ledger history
    const ledgerHistory = await LedgerEntry.aggregate([
        { $match: match },
        {
            $group: {
                _id: {
                    currency: "$currency",
                    period: {
                        $dateToString: {
                            format: dateFormat,
                            date: "$createdAt",
                            timezone: "UTC"
                        }
                    }
                },
                count: { $sum: 1 },
                debit: {
                    $sum: {
                        $cond: [
                            { $eq: ["$entryType", "debit"] },
                            "$amount",
                            0
                        ]
                    }
                },
                credit: {
                    $sum: {
                        $cond: [
                            { $eq: ["$entryType", "credit"] },
                            "$amount",
                            0
                        ]
                    }
                }
            }
        },
        { $sort: { "_id.period": 1, "_id.currency": 1 } }
    ]);

    // Format amounts
    const formatAmount = (amount) =>
        amount === null || amount === undefined
            ? "0"
            : amount.toString();

    // Return metrics
    return {
        tenantId: tenantId.trim(),

        period: {
            startDate: dateFilter.$gte || null,
            endDate: dateFilter.$lt || null,
            granularity
        },

        invoices: invoiceSummary.map((item) => ({
            currency: item._id.currency || "INR",
            status: item._id.status,
            count: item.count,
            amount: formatAmount(item.amount)
        })),

        ledger: ledgerSummary.map((item) => ({
            currency: item._id.currency || "INR",
            entryType: item._id.entryType,
            status: item._id.status,
            count: item.count,
            amount: formatAmount(item.amount)
        })),

        invoiceHistory: invoiceHistory.map((item) => ({
            currency: item._id.currency || "INR",
            period: item._id.period,
            count: item.count,
            amount: formatAmount(item.amount)
        })),

        ledgerHistory: ledgerHistory.map((item) => ({
            currency: item._id.currency || "INR",
            period: item._id.period,
            count: item.count,
            debit: formatAmount(item.debit),
            credit: formatAmount(item.credit)
        }))
    };
};

module.exports = {
    getBillingMetrics
};
