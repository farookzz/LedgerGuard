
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
        const error = new Error(
            "A valid positive amount is required; use a string for decimal amounts"
        );
        error.statusCode = 400;
        throw error;
    }

    if (
        body.currency !== undefined &&
        (
            typeof body.currency !== "string" ||
            !/^[A-Za-z]{3}$/.test(body.currency.trim())
        )
    ) {
        const error = new Error("A valid three-letter currency code is required");
        error.statusCode = 400;
        throw error;
    }

    if (
        body.invoiceId !== undefined &&
        body.invoiceId !== null &&
        (
            typeof body.invoiceId !== "string" ||
            !body.invoiceId.trim()
        )
    ) {
        const error = new Error("Invoice ID must be a non-empty string");
        error.statusCode = 400;
        throw error;
    }

    if (
        body.description !== undefined &&
        typeof body.description !== "string"
    ) {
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

const sendExistingIdempotencyResult = (res, record, requestHash) => {
    const result = validateExistingIdempotencyRecord({
        existingRecord: record,
        requestHash
    });

    if (result.action === "replay") {
        return res
            .status(record.response.statusCode)
            .json(JSON.parse(JSON.stringify(record.response.body)));
    }

    if (result.action === "in_progress") {
        return res.status(409).json({
            success: false,
            code: "IDEMPOTENCY_REQUEST_IN_PROGRESS",
            message: "A request with this idempotency key is already processing"
        });
    }

    return null;
};

router.post(
    "/ledger",
    authMiddleware,
    tenantMiddleware,
    async (req, res) => {
        const tenantId = req.user.tenantId;
        const idempotencyKey = req.get("Idempotency-Key");

        let reservationCreated = false;
        let transactionId = null;

        try {
            if (!idempotencyKey || !idempotencyKey.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Idempotency-Key header is required"
                });
            }

            const normalizedKey = idempotencyKey.trim();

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
                idempotencyKey: normalizedKey
            }).exec();

            const existingResponse = sendExistingIdempotencyResult(
                res,
                existingRecord,
                requestHash
            );

            if (existingResponse) {
                return existingResponse;
            }

            // Reserve the key in its own transaction.
            // A concurrent request may win this reservation.
            let reservation;

            try {
                reservation = await executeTransaction(
                    tenantId,
                    async ({ session, models }) => {
                        return await reserveIdempotencyKey({
                            Idempotency: models.Idempotency,
                            tenantId,
                            idempotencyKey: normalizedKey,
                            requestHash,
                            session
                        });
                    }
                );
            } catch (error) {
                const isWriteConflict =
                    error.code === 112 ||
                    error.code === 11201 ||
                    error.hasErrorLabel?.("TransientTransactionError");

                if (!isWriteConflict) {
                    throw error;
                }

                // Re-check after the competing transaction has had a chance
                // to commit its reservation.
                const concurrentRecord = await req.models.Idempotency.findOne({
                    tenantId,
                    idempotencyKey: normalizedKey
                }).exec();

                if (!concurrentRecord) {
                    throw error;
                }

                const concurrentResponse = sendExistingIdempotencyResult(
                    res,
                    concurrentRecord,
                    requestHash
                );

                if (concurrentResponse) {
                    return concurrentResponse;
                }

                throw error;
            }

            if (!reservation || !reservation.transactionId) {
                throw new Error("Idempotency reservation token was not returned");
            }

            transactionId = reservation.transactionId;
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
                        idempotencyKey: normalizedKey,
                        transactionId,
                        response,
                        session
                    });

                    return response;
                }
            );

            return res
                .status(savedResponse.statusCode)
                .json(savedResponse.body);

        } catch (error) {
            // Mark failed only if this request successfully reserved the key.
            // The ownership token protects a newer retry's reservation.
            if (reservationCreated && transactionId) {
                try {
                    await executeTransaction(
                        tenantId,
                        async ({ session, models }) => {
                            await markIdempotencyRecordAsFailed({
                                Idempotency: models.Idempotency,
                                tenantId,
                                idempotencyKey: idempotencyKey.trim(),
                                transactionId,
                                session
                            });
                        }
                    );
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
