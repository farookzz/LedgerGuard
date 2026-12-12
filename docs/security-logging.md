Security & Logging

LedgerGuard implements security hardening and request tracing to improve API security, error handling, and backend monitoring.

 1. JWT Authentication

- Validates JWT authentication tokens.
- Restricts verification to the supported signing algorithm.
- Rejects unsupported algorithms.
- Validates Bearer token format in authorization headers.

 2. Request Tracing

- Generates a unique request ID for incoming requests.
- Supports the `X-Request-ID` response header.
- Logs request completion details in structured JSON format.
- Helps trace individual API requests during debugging.

 3. Tenant Middleware Logging

- Handles tenant database connection errors.
- Records request IDs in relevant error logs.
- Improves visibility into tenant-related failures.
- Avoids exposing sensitive information in request logs.

 4. Testing

Security and logging functionality is covered by automated tests, including:

- JWT authentication validation.
- Unsupported JWT algorithm rejection.
- Request tracing and completion logging.
- Tenant middleware success and failure scenarios.

The complete backend test suite has also been executed successfully.
