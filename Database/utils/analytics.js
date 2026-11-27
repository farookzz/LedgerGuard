
const { getTenantDatabase } = require("../config/tenantDatabase");

const getInvoiceAnalytics = async (tenantId) => {
    const { models } = await getTenantDatabase(tenantId);

    const result = await models.Invoice.aggregate([
        {
            $facet: {
                summary: [
                    {
                        $group: {
                            _id: "$currency",
                            totalInvoices: { $sum: 1 },
                            totalAmount: { $sum: "$amount" }
                        }
                    }
                ],
                statusBreakdown: [
                    {
                        $group: {
                            _id: "$status",
                            count: { $sum: 1 }
                        }
                    }
                ],
                monthlyTrend: [
                    {
                        $group: {
                            _id: {
                                year: { $year: "$createdAt" },
                                month: { $month: "$createdAt" },
                                currency: "$currency"
                            },
                            count: { $sum: 1 },
                            amount: { $sum: "$amount" }
                        }
                    },
                    { $sort: { "_id.year": 1, "_id.month": 1 } }
                ]
            }
        }
    ]);

    return result[0];
};

const getLedgerAnalytics = async (tenantId) => {
    const { models } = await getTenantDatabase(tenantId);

    const result = await models.LedgerEntry.aggregate([
        {
            $facet: {
                summary: [
                    {
                        $group: {
                            _id: "$currency",
                            totalEntries: { $sum: 1 },
                            totalAmount: { $sum: "$amount" }
                        }
                    }
                ],
                typeBreakdown: [
                    {
                        $group: {
                            _id: {
                                type: "$entryType",
                                currency: "$currency"
                            },
                            count: { $sum: 1 },
                            amount: { $sum: "$amount" }
                        }
                    }
                ],
                statusBreakdown: [
                    {
                        $group: {
                            _id: "$status",
                            count: { $sum: 1 }
                        }
                    }
                ]
            }
        }
    ]);

    return result[0];
};

const getTenantAnalytics = async () => {
    const { mongoose } = require("../config/database");
    const tenantSchema = require("../models/Tenant").schema;

    const Tenant = mongoose.connection.models.Tenant ||
        mongoose.connection.model("Tenant", tenantSchema);

    return Tenant.aggregate([
        {
            $group: {
                _id: "$status",
                count: { $sum: 1 }
            }
        }
    ]);
};

module.exports = {
    getInvoiceAnalytics,
    getLedgerAnalytics,
    getTenantAnalytics
};
