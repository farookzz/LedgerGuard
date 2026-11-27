
const crypto = require("crypto");

// Validate and normalize required string values
const validateRequiredString = (value, fieldName) => {
    if (typeof value !== "string" || !value.trim()) {
        throw new Error(`${fieldName} must be a non-empty string`);
    }

    return value.trim();
};

// Convert JSON-compatible values into a consistent JSON string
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
                throw new Error(
                    "BigInt is not supported in request payload"
                );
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

        const result = {};

        for (const key of Object.keys(current).sort()) {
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

// Generate a consistent SHA-256 request hash
const createRequestHash = (payload) => {
    return crypto
        .createHash("sha256")
        .update(stableStringify(payload))
        .digest("hex");
};

// Create an HTTP conflict error
const createConflictError = (message) => {
    const error = new Error(message);

    error.statusCode = 409;
    error.code = "IDEMPOTENCY_CONFLICT";

    return error;
};

// Find an existing idempotency record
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

    return query.exec();
};

// Validate an existing idempotency record
const validateExistingIdempotencyRecord = ({
    existingRecord,
    requestHash
}) => {
    if (!existingRecord) {
        return {
            action: "proceed"
        };
    }

    // Reject a different payload for the same key
    if (existingRecord.requestHash !== requestHash) {
        throw createConflictError(
            "Idempotency key already used with a different request"
        );
    }

    // Replay the original response
    if (existingRecord.status === "completed") {
        return {
            action: "replay",
            response: existingRecord.response
        };
    }

    // Prevent simultaneous processing
    if (existingRecord.status === "processing") {
        return {
            action: "in_progress"
        };
    }

    // Allow retry of a previously failed request
    if (existingRecord.status === "failed") {
        return {
            action: "retry"
        };
    }

    throw new Error(
        `Unexpected idempotency status: ${existingRecord.status}`
    );
};

// Reserve a new idempotency key or reclaim a failed record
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

    // Check whether the key already exists
    const existingRecord = await findExistingIdempotencyRecord({
        Idempotency,
        tenantId: normalizedTenantId,
        idempotencyKey: normalizedKey,
        session
    });

    if (existingRecord) {
        // Same key with a different payload is not allowed
        if (existingRecord.requestHash !== normalizedHash) {
            throw createConflictError(
                "Idempotency key already used with a different request"
            );
        }

        // Atomically reclaim a failed request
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

        // Existing processing/completed record or another retry won
        const duplicateError = new Error(
            "This idempotency key is already being processed or has been used"
        );

        duplicateError.code = "IDEMPOTENCY_KEY_ALREADY_EXISTS";
        duplicateError.statusCode = 409;

        throw duplicateError;
    }

    // Create a new processing record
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
            // Do not query again using a possibly aborted transaction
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

// Mark an idempotency record as completed
const completeIdempotencyRecord = async ({
    Idempotency,
    tenantId,
    idempotencyKey,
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

    const record = await Idempotency.findOneAndUpdate(
        {
            tenantId: normalizedTenantId,
            idempotencyKey: normalizedKey,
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
        throw new Error("Processing idempotency record not found");
    }

    return record;
};

module.exports = {
    createRequestHash,
    findExistingIdempotencyRecord,
    validateExistingIdempotencyRecord,
    reserveIdempotencyKey,
    completeIdempotencyRecord
};
