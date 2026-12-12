const crypto = require("crypto");
const assert = require("node:assert/strict");

const {
    signPayload,
    verifySignature
} = require("./src/services/rsaSignatureService");

// 1. Original payload
const originalPayload = JSON.stringify({
    transactionId: "LG33_TEST_001",
    amount: 500
});

// 2. Create digital signature
const signature = signPayload(originalPayload);

assert.ok(signature, "Signature should be created");
console.log("PASS: Signature created");

// 3. Verify original payload
assert.equal(
    verifySignature(originalPayload, signature),
    true,
    "Original payload should be verified"
);
console.log("PASS: Original payload verification");

// 4. Modify payload
const modifiedPayload = JSON.stringify({
    transactionId: "LG33_TEST_001",
    amount: 1000
});

assert.equal(
    verifySignature(modifiedPayload, signature),
    false,
    "Modified payload must fail verification"
);
console.log("PASS: Modified payload rejected");

// 5. Invalid signature
assert.equal(
    verifySignature(originalPayload, "invalid-signature"),
    false,
    "Invalid signature must be rejected"
);
console.log("PASS: Invalid signature rejected");

// 6. Generate an unrelated RSA key pair
const { publicKey: wrongPublicKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: {
        type: "spki",
        format: "pem"
    },
    privateKeyEncoding: {
        type: "pkcs8",
        format: "pem"
    }
});

// 7. Verify with wrong public key
const wrongKeyResult = crypto.verify(
    "sha256",
    Buffer.from(originalPayload),
    {
        key: wrongPublicKey,
        padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
        saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST
    },
    Buffer.from(signature, "base64")
);

assert.equal(
    wrongKeyResult,
    false,
    "Wrong public key must fail verification"
);
console.log("PASS: Wrong public key rejected");

// Final result
console.log("\nALL RSA SECURITY TESTS PASSED");