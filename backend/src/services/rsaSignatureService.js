const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const KEYS_DIR = path.join(__dirname, "../../keys");

const PRIVATE_KEY_PATH = path.join(KEYS_DIR, "private.pem");
const PUBLIC_KEY_PATH = path.join(KEYS_DIR, "public.pem");

// Convert payload into Buffer
const normalizePayload = (payload) => {
    if (typeof payload === "string" || Buffer.isBuffer(payload)) {
        return Buffer.from(payload);
    }

    throw new TypeError("Payload must be a string or Buffer");
};

// Create a digital signature using the private key
const signPayload = (payload) => {
    const data = normalizePayload(payload);
    const privateKey = fs.readFileSync(PRIVATE_KEY_PATH, "utf8");

    const signature = crypto.sign("sha256", data, {
        key: privateKey,
        padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
        saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST
    });

    return signature.toString("base64");
};

// Verify a digital signature using the public key
const verifySignature = (payload, signature) => {
    const data = normalizePayload(payload);

    // Reject invalid signature input
    if (
        typeof signature !== "string" ||
        signature.length === 0 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(signature) ||
        signature.length % 4 !== 0
    ) {
        return false;
    }

    // Read public key
    const publicKey = fs.readFileSync(PUBLIC_KEY_PATH, "utf8");

    // Convert Base64 signature into Buffer
    const signatureBuffer = Buffer.from(signature, "base64");

    // Verify signature
    return crypto.verify("sha256", data, {
        key: publicKey,
        padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
        saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST
    }, signatureBuffer);
};

module.exports = {
    signPayload,
    verifySignature
};