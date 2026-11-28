
const crypto = require("crypto");

// Validate and normalize required string values.
const validateRequiredString = (value, fieldName) => {
    if (typeof value !== "string" || !value.trim()) {
        throw new Error(`${fieldName} must be a non-empty string`);
    }

    return value.trim();
};

// Convert JSON-compatible values into a consistent JSON string.
const stableStringify = (value) => {
    const normalize = (current, inArray = false) => {
        if (
            current === undefined ||
            typeof current === "function" ||
            typeof current === "symbol"
        ) {
            return inArray ? null : undefined;
        }

        if (current === null || typeof current !== "object") {
            if (typeof current === "bigint") {
                throw new Error("BigInt is not supported in request payload");
            }

            if (
                typeof current === "number" &&
                !Number.isFinite(current)
            ) {
                return null;
            }

            return current;
        }

        if (current instanceof Date) {
            return Number.isNaN(current.getTime())
                ? null
                : current.toJSON();
        }

        if (Array.isArray(current)) {
            return current.map(item => normalize(item, true));
        }

        const sortedKeys = Object.keys(current).sort();
        const result = {};

        for (const key of sortedKeys) {
            const normalizedValue = normalize(current[key]);

            if (normalizedValue !== undefined) {
                result[key] = normalizedValue;
            }
        }

        return result;
    };

    const result = JSON.stringify(normalize(value));

    if (result === undefined) {
        throw new Error("Invalid request payload");
    }

    return result;
};

// Generate a consistent SHA-256 request hash.
const createRequestHash = (payload) => {
    const requestString = stableStringify(payload);

    return crypto
        .createHash("sha256")
        .update(requestString)
        .digest("hex");
};

// Find an existing idempotency record.
const findExistingIdempotencyRecord = async ({
    Idempotency,
    tenantId,
    idempotencyKey,
    session
}) => {
    if (!Idempotency) {
        throw new Error("Idempotency model is required");
    }

    const normalizedTenantId = validateRequiredString(
        tenantId,
        "Tenant ID"
    );

    const normalizedKey = validateRequiredString(
        idempotencyKey,
        "Idempotency key"
    );

    let query = Idempotency.findOne({
        tenantId: normalizedTenantId,
        idempotencyKey: normalizedKey
    });

    if (session) {
        query = query.session(session);
    }

    return await query.exec();
};

// Validate an existing idempotency record.
const validateExistingIdempotencyRecord = ({
    existingRecord,
    requestHash
}) => {
    if (!existingRecord) {
        return { action: "proceed" };
    }

    if (existingRecord.requestHash !== requestHash) {
        const error = new Error(
            "Idempotency key already used with a different request"
        );

        error.statusCode = 409;
        error.code = "IDEMPOTENCY_CONFLICT";

        throw error;
    }

    if (existingRecord.status === "completed") {
        return {
            action: "replay",
            response: existingRecord.response
        };
    }

    if (existingRecord.status === "processing") {
        return { action: "in_progress" };
    }

    if (existingRecord.status === "failed") {
        return { action: "retry" };
    }

    throw new Error(
        `Unexpected idempotency status: ${existingRecord.status}`
    );
};

// Reserve a new idempotency key or reclaim a failed reservation.
const reserveIdempotencyKey = async ({
    Idempotency,
    tenantId,
    idempotencyKey,
    requestHash,
    session
}) => {
    if (!Idempotency) {
        throw new Error("Idempotency model is required");
    }

    if (!session) {
        throw new Error("MongoDB session is required");
    }

    const normalizedTenantId = validateRequiredString(
        tenantId,
        "Tenant ID"
    );

    const normalizedKey = validateRequiredString(
        idempotencyKey,
        "Idempotency key"
    );

    const normalizedHash = validateRequiredString(
        requestHash,
        "Request hash"
    );

    const existingRecord = await findExistingIdempotencyRecord({
        Idempotency,
        tenantId: normalizedTenantId,
        idempotencyKey: normalizedKey,
        session
    });

    if (existingRecord) {
        if (existingRecord.requestHash !== normalizedHash) {
            const error = new Error(
                "Idempotency key already used with a different request"
            );

            error.statusCode = 409;
            error.code = "IDEMPOTENCY_CONFLICT";

            throw error;
        }

        if (existingRecord.status === "failed") {
            const retriedRecord = await Idempotency.findOneAndUpdate(
                {
                    tenantId: normalizedTenantId,
                    idempotencyKey: normalizedKey,
                    requestHash: normalizedHash,
                    status: "failed"
                },
                {
                    $set: {
                        status: "processing",
                        transactionId: crypto.randomUUID(),
                        completedAt: null
                    },
                    $unset: {
                        response: 1
                    }
                },
                {
                    new: true,
                    runValidators: true,
                    session
                }
            );

            if (retriedRecord) {
                return retriedRecord;
            }
        }

        const duplicateError = new Error(
            "This idempotency key is already being processed or has been used"
        );

        duplicateError.code = "IDEMPOTENCY_KEY_ALREADY_EXISTS";
        duplicateError.statusCode = 409;

        throw duplicateError;
    }

    const record = new Idempotency({
        tenantId: normalizedTenantId,
        idempotencyKey: normalizedKey,
        requestHash: normalizedHash,
        status: "processing",
        transactionId: crypto.randomUUID()
    });

    try {
        await record.save({ session });
        return record;
    } catch (error) {
        if (error.code === 11000) {
            const duplicateError = new Error(
                "This idempotency key was reserved by another request"
            );

            duplicateError.code = "IDEMPOTENCY_KEY_ALREADY_EXISTS";
            duplicateError.statusCode = 409;

            throw duplicateError;
        }

        throw error;
    }
};

// Complete a reservation only if this request still owns it.
const completeIdempotencyRecord = async ({
    Idempotency,
    tenantId,
    idempotencyKey,
    transactionId,
    response,
    session
}) => {
    if (!Idempotency) {
        throw new Error("Idempotency model is required");
    }

    if (!session) {
        throw new Error("MongoDB session is required");
    }

    const normalizedTenantId = validateRequiredString(
        tenantId,
        "Tenant ID"
    );

    const normalizedKey = validateRequiredString(
        idempotencyKey,
        "Idempotency key"
    );

    const normalizedTransactionId = validateRequiredString(
        transactionId,
        "Transaction ID"
    );

    const record = await Idempotency.findOneAndUpdate(
        {
            tenantId: normalizedTenantId,
            idempotencyKey: normalizedKey,
            transactionId: normalizedTransactionId,
            status: "processing"
        },
        {
            $set: {
                status: "completed",
                response,
                completedAt: new Date()
            }
        },
        {
            new: true,
            runValidators: true,
            session
        }
    );

    if (!record) {
        throw new Error(
            "Processing idempotency record not found or reservation ownership lost"
        );
    }

    return record;
};

// Persist failure using a NEW transaction after the billing transaction aborts.
// Only the current reservation owner may mark the record as failed.
const markIdempotencyRecordAsFailed = async ({
    Idempotency,
    tenantId,
    idempotencyKey,
    transactionId,
    session
}) => {
    if (!Idempotency) {
        throw new Error("Idempotency model is required");
    }

    if (!session) {
        throw new Error("MongoDB session is required");
    }

    const normalizedTenantId = validateRequiredString(
        tenantId,
        "Tenant ID"
    );

    const normalizedKey = validateRequiredString(
        idempotencyKey,
        "Idempotency key"
    );

    const normalizedTransactionId = validateRequiredString(
        transactionId,
        "Transaction ID"
    );

    const record = await Idempotency.findOneAndUpdate(
        {
            tenantId: normalizedTenantId,
            idempotencyKey: normalizedKey,
            transactionId: normalizedTransactionId,
            status: "processing"
        },
        {
            $set: {
                status: "failed",
                completedAt: null
            },
            $unset: {
                response: 1
            }
        },
        {
            new: true,
            runValidators: true,
            session
        }
    );

    if (!record) {
        throw new Error(
            "Processing idempotency record not found or reservation ownership lost"
        );
    }

    return record;
};

module.exports = {
    createRequestHash,
    findExistingIdempotencyRecord,
    validateExistingIdempotencyRecord,
    reserveIdempotencyKey,
    completeIdempotencyRecord,
    markIdempotencyRecordAsFailed
};
