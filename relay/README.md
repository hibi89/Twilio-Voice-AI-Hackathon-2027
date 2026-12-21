# Second Count • Twilio ConversationRelay prototype

A supplier reports 24 extra units, interrupts the agent, then clarifies that these are the same boxes. A stale "yes" cannot confirm the earlier proposal. This is a single-call synthetic exercise. No payment or real inventory changes are possible. Disconnecting ends the session and discards unfinished suggestions.

Run Node 24 with npm ci and npm test in this directory. Tests use synthetic signed HTTP requests and a local WebSocket. No telephony account is needed for tests.

For an authorized real call, configure PUBLIC_ORIGIN as the HTTPS origin without a trailing slash, TWILIO_NUMBER in E.164 format and TWILIO_AUTH_TOKEN as a server secret. Run npm start behind a TLS proxy to 127.0.0.1:8080 with WebSocket upgrades and signature headers preserved. Route Twilio Voice inbound POST to /incoming. The response connects to /relay. No outbound calls are supported.

The short phrase demo works with "new shipment", "same boxes", "stop" and "yes". For free-form speech, set MODEL_URL to an approved HTTPS chat completions endpoint, MODEL_ID and MODEL_TOKEN on the server. This sends up to 200 characters of an unrecognized final utterance to the configured processor. Use synthetic examples only, disclose processing and obtain any required consent first. Never commit settings. Use a restricted test number and provider spending controls. Live telephony, costs, latency and model integration still need separate verification.

MIT applies only to this directory's original example. Dependencies keep their own terms.
