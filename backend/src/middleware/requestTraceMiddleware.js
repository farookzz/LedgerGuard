const { randomUUID } = require("node:crypto");

const requestTraceMiddleware = (req, res, next) => {
    const requestId = randomUUID();
    const startTime = process.hrtime.bigint();

    req.requestId = requestId;

    res.setHeader("X-Request-ID", requestId);

    res.on("finish", () => {
        const durationMs =
            Number(process.hrtime.bigint() - startTime) / 1e6;

        const logEntry = {
            level: "info",
            message: "HTTP request completed",
            timestamp: new Date().toISOString(),
            requestId,
            method: req.method,
            path: req.path,
            statusCode: res.statusCode,
            durationMs: Number(durationMs.toFixed(2))
        };

        console.log(JSON.stringify(logEntry));
    });

    next();
};

module.exports = requestTraceMiddleware;
