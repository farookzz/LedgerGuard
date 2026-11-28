const express = require("express");

const authMiddleware = require("../middleware/authMiddleware");
const tenantMiddleware = require("../middleware/tenantMiddleware");

const { executeTransaction } = require("../../../Database/utils/transaction");

const {
    createRequestHash,
    validateExistingIdempotencyRecord,
    reserveIdempotencyKey,
    completeIdempotencyRecord,
    markIdempotencyRecordAsFailed
} = require("../services/idempotencyService");

const { createLedgerEntry } = require("../services/billingLedgerService");

const router = express.Router();

const sendError = (res, error) => {
    const statusCode = error.statusCode || 500;

    return res.status(statusCode).json({
        success: false,
        code: error.code || "BILLING_REQUEST_FAILED",
        message: statusCode === 500
            ? "Unable to process billing request"
            : error.message
    });
};

const validatePayload = (body) => {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        const error = new Error("A valid request body is required");
        error.statusCode = 400;
        throw error;
    }

    if (!["debit", "credit"].includes(body.entryType)) {
        const error = new Error("Entry type must be debit or credit");
        error.statusCode = 400;
        throw error;
    }

    if (
        (typeof body.amount !== "string" && typeof body.amount !== "number") ||
        (typeof body.amount === "number" && !Number.isSafeInteger(body.amount)) ||
        !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(String(body.amount)) ||
        /^0+(?:\.0+)?$/.test(String(body.amount))
    ) {
        const error = new Error("A valid positive amount is required; use a string for decimal amounts");
        error.statusCode = 400;
        throw error;
    }

    if (body.currency !== undefined &&
        (typeof body.currency !== "string" || !/^[A-Za-z]{3}$/.test(body.currency.trim()))) {
        const error = new Error("A valid three-letter currency code is required");
        error.statusCode = 400;
        throw error;
    }

    if (body.invoiceId !== undefined &&
        body.invoiceId !== null &&
        (typeof body.invoiceId !== "string" || !body.invoiceId.trim())) {
        const error = new Error("Invoice ID must be a non-empty string");
        error.statusCode = 400;
        throw error;
    }

    if (body.description !== undefined && typeof body.description !== "string") {
        const error = new Error("Description must be a string");
        error.statusCode = 400;
        throw error;
    }
};

const serializeLedgerEntry = (entry) => {
    const data = entry.toObject();

    return {
        ...data,
        amount: data.amount.toString()
    };
};

router.post(
    "/ledger",
    authMiddleware,
    tenantMiddleware,
    async (req, res) => {
        const tenantId = req.user.tenantId;
        const idempotencyKey = req.get("Idempotency-Key");

        let reservationCreated = false;

        try {
            if (!idempotencyKey || !idempotencyKey.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Idempotency-Key header is required"
                });
            }

            validatePayload(req.body);

            const payload = {
                invoiceId: req.body.invoiceId ?? null,
                entryType: req.body.entryType,
                amount: req.body.amount,
                currency: req.body.currency ?? "INR",
                description: req.body.description ?? ""
            };

            const requestHash = createRequestHash(payload);

            // Check for an existing request before reserving the key.
            const existingRecord = await req.models.Idempotency.findOne({
                tenantId,
                idempotencyKey: idempotencyKey.trim()
            }).exec();

            const existingResult = validateExistingIdempotencyRecord({
                existingRecord,
                requestHash
            });

            if (existingResult.action === "replay") {
                const savedResponse = existingResult.response;

                return res
                    .status(savedResponse.statusCode)
                    .json(savedResponse.body);
            }

            if (existingResult.action === "in_progress") {
                return res.status(409).json({
                    success: false,
                    code: "IDEMPOTENCY_REQUEST_IN_PROGRESS",
                    message: "A request with this idempotency key is already processing"
                });
            }

            // Reserve in its own transaction so billing rollback
            // cannot remove the reservation.
            await executeTransaction(tenantId, async ({ session, models }) => {
                await reserveIdempotencyKey({
                    Idempotency: models.Idempotency,
                    tenantId,
                    idempotencyKey,
                    requestHash,
                    session
                });
            });

            reservationCreated = true;

            // Create the ledger entry and complete idempotency atomically.
            const savedResponse = await executeTransaction(
                tenantId,
                async ({ session, models }) => {
                    const ledgerEntry = await createLedgerEntry({
                        LedgerEntry: models.LedgerEntry,
                        tenantId,
                        ...payload,
                        session
                    });

                    const responseBody = {
                        success: true,
                        message: "Ledger entry created successfully",
                        data: serializeLedgerEntry(ledgerEntry)
                    };

                    const response = {
                        statusCode: 201,
                        body: responseBody
                    };

                    await completeIdempotencyRecord({
                        Idempotency: models.Idempotency,
                        tenantId,
                        idempotencyKey,
                        response,
                        session
                    });

                    return response;
                }
            );

            return res.status(savedResponse.statusCode).json(savedResponse.body);

        } catch (error) {
            // Mark failed only if this request successfully reserved the key.
            if (reservationCreated) {
                try {
                    await executeTransaction(tenantId, async ({ session, models }) => {
                        await markIdempotencyRecordAsFailed({
                            Idempotency: models.Idempotency,
                            tenantId,
                            idempotencyKey,
                            session
                        });
                    });
                } catch (failureError) {
                    console.error(
                        "Could not mark idempotency request as failed:",
                        failureError.message
                    );
                }
            }

            return sendError(res, error);
        }
    }
);

module.exports = router;
