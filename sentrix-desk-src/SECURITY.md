# Security

## Reporting a problem
Please do **not** open a public issue for a security problem. Send the details to **security@YOUR-DOMAIN** (replace this address before publishing the repository) and include steps to reproduce. You will get an answer within 3 working days.

## Supported versions
Only the latest minor release of the latest major version gets security fixes. Servers following the `:2` image channel receive them automatically (see DEPLOY.md).

## What is already built in
Passwords with scrypt, hashed session and API tokens, optional two-factor sign-in, role checks on every route, per-workspace isolation of data and secrets, SSRF guard for outgoing requests, signed Stripe webhooks, strict Content-Security-Policy, rate limits on sign-in, password reset and webhooks, an audit log, and encrypted secrets at rest. The test suite (`npm test`) checks these.
