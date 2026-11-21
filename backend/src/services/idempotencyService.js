const crypto = require("crypto");

// Generate a unique hash for the request payload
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
        if (current === undefined || typeof current === "function" ||
            typeof current === "symbol") {
            return inArray ? null : undefined;
        }

        if (current === null || typeof current !== "object") {
            if (typeof current === "bigint") {
                throw new Error("BigInt is not supported in request payload");
            }

            if (typeof current === "number" && !Number.isFinite(current)) {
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

// Generate a consistent SHA-256 request hash
const createRequestHash = (payload) => {
    const requestString = stableStringify(payload);

    return crypto
        .createHash("sha256")
        .update(requestString)
        .digest("hex");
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

    return await query.exec();
};

// Validate an existing idempotency record
const validateExistingIdempotencyRecord = ({
    existingRecord,
    requestHash
}) => {
    // No previous record: allow a new request
    if (!existingRecord) {
        return {
            action: "proceed"
        };
    }

    // Same key but different request payload
    if (existingRecord.requestHash !== requestHash) {
        const error = new Error(
            "Idempotency key already used with a different request"
        );

        error.statusCode = 409;
        throw error;
    }

    // Request was already completed
    if (existingRecord.status === "completed") {
        return {
            action: "replay",
            response: existingRecord.response
        };
    }

    // Request is still processing
    if (existingRecord.status === "processing") {
        return {
            action: "in_progress"
        };
    }

    // Previous request failed
  if (existingRecord.status === "failed") {
    return {
        action: "failed"
    };
}

// Unexpected status
throw new Error(
    `Unexpected idempotency status: ${existingRecord.status}`
);
};
// Reserve a new idempotency key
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

    const normalizedTenantId = validateRequiredString(tenantId, "Tenant ID");
    const normalizedKey = validateRequiredString(idempotencyKey, "Idempotency key");
    const normalizedHash = validateRequiredString(requestHash, "Request hash");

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
                "This idempotency key has already been used"
            );
            duplicateError.code = "IDEMPOTENCY_KEY_ALREADY_EXISTS";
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