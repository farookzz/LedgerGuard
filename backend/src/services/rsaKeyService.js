
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const KEYS_DIR = path.join(__dirname, "../../keys");

const generateRSAKeyPair = () => {
    const privateKeyPath = path.join(KEYS_DIR, "private.pem");
    const publicKeyPath = path.join(KEYS_DIR, "public.pem");

    // Prevent accidental overwriting of existing keys
    if (
        fs.existsSync(privateKeyPath) ||
        fs.existsSync(publicKeyPath)
    ) {
        throw new Error(
            "RSA keys already exist. Generation cancelled."
        );
    }

    // Generate RSA public and private keys
    const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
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

    // Create keys directory if it does not exist
    fs.mkdirSync(KEYS_DIR, { recursive: true });

    // Save private key securely
    fs.writeFileSync(
        privateKeyPath,
        privateKey,
        { mode: 0o600, flag: "wx" }
    );

    // Save public key
    fs.writeFileSync(
        publicKeyPath,
        publicKey,
        { flag: "wx" }
    );

    return { publicKey };
};

module.exports = { generateRSAKeyPair };
