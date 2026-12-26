# Second Count • Twilio ConversationRelay prototype

A supplier reports 24 extra units, interrupts the agent, then clarifies that these are the same boxes. A stale "yes" cannot confirm the earlier proposal. This is a single-call synthetic exercise. No payment or real inventory changes are possible. Disconnecting ends the session and discards unfinished suggestions.

Run Node 24 with npm ci and npm test in this directory. Tests use synthetic signed HTTP requests and a local WebSocket. No telephony account is needed for tests.

For an authorized real call, configure PUBLIC_ORIGIN as the HTTPS origin without a trailing slash, TWILIO_NUMBER in E.164 format and TWILIO_AUTH_TOKEN as a server secret. Run npm start behind a TLS proxy to 127.0.0.1:8080 with WebSocket upgrades and signature headers preserved. Route Twilio Voice inbound POST to /incoming. The response connects to /relay. No outbound calls are supported.

Try "we scanned those serials twice" or "we received a separate shipment." A local TF-IDF model compares short utterances with 24 synthetic phrases. When the evidence is weak, the default answer is a clarification question. Phrases such as "stop" or "not sure" clear the previous suggestion. The classifier cannot authorize a task. Only a separate spoken confirmation of the current proposal can do that.

For an optional model fallback only, set MODEL_URL to an approved HTTPS chat completions endpoint, MODEL_ID and MODEL_TOKEN on the server. This sends up to 200 characters of an unrecognized final utterance to the configured processor. Use synthetic examples only, disclose processing and obtain any required consent first. Never commit settings. Use a restricted test number and provider spending controls. Live telephony, costs, latency and hosted model integration still need separate verification.

## Try the correction

1. Say “Why?” to hear which serial numbers overlap.
2. Say “New shipment.” Interrupt the question with “Wait.” Then say “Yes.” There must be no active proposal.
3. Say “Same boxes” and “Yes.” The call flags a conflict at 76 distinct boxes. Another “Yes” cannot record it again.
4. In a fresh session, confirm “New shipment.” The agent asks for serial evidence. The count stays at 76.

## Follow a confirmed correction

The server writes a training task only after confirmation. Run `node queue.mjs list` on the same host in the server directory. A reviewer can run `node queue.mjs review <task-id>` to mark a handoff seen. The original 76 never increases. Reviewing cannot clear a shipment. A failure to save is reported to the caller.

Each task stores a random ID, a reason code and a reviewed flag. A separate SQLite table stores a keyed pseudonymous retry marker and expiry, never the call ID or text. Use a private, writable persistent volume and set TRAINING_DB for a different path. The default is second-count.sqlite. There is no public review endpoint or automated deletion. Unfinished proposals are discarded on hangup. Twilio call IDs are held in process memory for ten minutes to deduplicate signed webhook retries. When the same persistent SQLite database and account signing token are reused, consumed setup markers also block retries after restart for ten minutes from setup. Expired markers are removed on startup, on the next claim and periodically while running. This is a limited retry window. A call dropped before confirmation needs a fresh incoming call. Do not rotate the token mid-test. Processing times printed by the server omit speech recognition, telephony and playback. Provider retention settings are separate.

These are local protocol tests and hand-labelled examples, not independent speech recognition measurements. This repository does not provide a live number.

This standalone MIT demo was split from the relay example in [the planning repository](https://github.com/hibi89/Twilio-Voice-AI-Hackathon-2027/tree/79cd4438688f3e2a513409abf1b6aa2e7ec19d50/relay). Dependencies keep their own terms.
### Confirmation window
This local candidate gives each new proposal 30 seconds from the server's reply. After that, a "yes" asks the caller to repeat the change. Interrupting clears the proposal immediately. An error or conflicting partial also clears it. Telephone latency and the length of this window have not yet been validated on a live call.

## Offline rehearsal
Run node build-rehearsal.mjs and open Second-Count.html in your browser. This page uses the same local classifier and confirmation logic. It simulates messages only. It does not use the hosted classifier, a phone line, or the persistent review queue. Skip 30 s advances the session clock to test expiration. A new rehearsal clears its local requests.


## Readiness and demonstration

Run node preflight.mjs to check local configuration without calling a provider. Exit 2 means the configuration is incomplete. It never tests billing or live accessibility. Use a single server with private persistent storage. Use only a separately approved test number and fictitious replies. Confirm spending limits, call-retention settings and public routing before opening inbound access. No outbound dialer is included.

The relay requests both speech interruption and delivery of input during playback. To test an actual line, interrupt the agent before it completes its read-back. A subsequent isolated yes should not save anything. Say same boxes and wait until the full question ends before confirming. Check the worklist with node queue.mjs list. Only one new review should appear. Do not publish phone metadata, service credentials, local databases or real customer records.

The guided walkthrough resets the in-memory session before starting. Each step uses the same local dialogue code as a call. The error button sends a synthetic relay error, and skipping time forces a stale confirmation. Browser transcripts are local to that rehearsal.

Only explicit correction phrases can open a confirmation window. A free-form model suggestion requires the caller to restate the choice before yes can save it. A hesitation, interruption or relay error clears the previous choice. This is a constrained synthetic exercise, not general understanding of every spoken language.

## Local review totals

Run `node summary.mjs` with Node 24 in this folder. It reads an existing synthetic second-count.sqlite or the local worklist you select with TRAINING_DB. It does not start a server or send a request. Missing or unverifiable data produces an error, never an empty queue.

The four counters separate pending and reviewed corrections for repeat boxes and new shipments. A reviewed correction does not establish delivery or payment. The output contains no task identifiers or conversation text. Treat even totals as internal. Read the latest snapshot instead of adding snapshots together. A changed or pruned database requires a fresh local binding. The in-memory comparison helper does not authenticate network senders or distinguish two different histories with indistinguishable totals.

## When a save cannot be verified

On the local SQLite relay, an uncertain save freezes further writes for that call. On a later final prompt the relay can only check the original task and reason. A match confirms that a request is on file. It says nothing about reviewer approval, delivery, playback or payment. An absent or unavailable record requires human review, even when no write actually occurred. A conflict stays locked for this call. To avoid repeating a request, check the worklist before calling again. Different calls are not linked by identity.

This is a synthetic training flow. The standalone text rehearsal has no persistent worklist. Run node --test recheck.test.mjs to exercise the local relay without live calls.

## Check for missing tasks before reviewing

On this version the local relay reserves a random task ID before accepting prompts. Confirmation stores the fixed reason before the worklist write. The two records are deliberately separate. A clean exit without a save attempt removes the empty reservation. Run node queue.mjs list or node coverage.mjs on the same private host. Exit 2 means inspect exceptions. Missing or unreadable data is an error. Neither command creates a missing database.

OPEN_OR_INTERRUPTED may be an active call, a crash, or an interrupted write. MISSING_TASK means a confirmed intent has no matching task in this snapshot. CONFLICT means inconsistent data. Wait for active calls to finish and check again. Keep affected cases on hold for human review. Do not retry, overwrite, infer a payment, or infer receipt of speech. Summary export is withheld while any exception remains. No automatic exception removal or replay. Session IDs and reason codes stay local. There is no caller identity, no cross-call deduplication and no callback mechanism.

Use a new unused TRAINING_DB path for this candidate. Do not overwrite or migrate an old worklist. The server and reports refuse existing files missing the generation marker or any required table. Keep earlier versions and their readers together. The journal covers only calls admitted by this version. Legacy tasks have no historical coverage. A missing journal blocks inspection. This cannot detect loss or restoration of the entire database, failures before admission, or a prior database silently replaced with a new one. Preserve the private volume and verify its identity independently.

## Internal snapshot for the shift lead

Run node signal.mjs from the private folder on the training host. Use the newly printed Review-*.html filename only. Reports are static, in Korean, and marked with the start of the query in Korean time. Never publish them. The HTML template monitor.html is not a report. Exit 2 means check exceptions, exit 1 means unavailable or not created, exit 0 means no exceptions in this snapshot. If creation fails, no previous report becomes current. The aggregate is additional to the strict summary. It never changes a task or starts a call.

Only a matching task and session reason contribute to pending and reviewed. Unlinked tasks, open or interrupted sessions, missing tasks and conflicting pairs each appear in a separate count. Consult node queue.mjs list locally for the detailed synthetic worklist. A snapshot cannot prove source completeness or freshness after the read.

## Reading the rehearsal
Open Second-Count.html from disk. Begin walkthrough runs the conversation one step at a time. After the fifth step, try Yes again. The counter should stay at one. The slips contain 100 claims with 24 repeats. The screen shows a text simulation with an in-memory training queue. No microphone or live connection. The optional SQLite server above is a separate local integration. Rebuild the offline page with node build-rehearsal.mjs. Do not use it as evidence of real telephone or voice quality.

## Session and task checks in this build
Each review must match a local session with the same random identifier and final reason. UNBOUND_TASK means the work item lost its session, even if someone had already reviewed it. It stays in the database for inspection, is excluded from actionable CLI rows and blocks a summary. A successful write is read back before confirmation. Do not repair a missing session by inserting a matching record. Restore an intact local snapshot or investigate with the responsible reviewer. Test fixtures that exercise successful saves now reserve a session and record the intent first. The separate binding tests exercise the older orphan case.

## Simulate a missing save response
Open Second-Count.html and choose Lose the reply below the conversation. This is a second, isolated exercise in memory using the same session logic as the text rehearsal. A corrected request is recorded, but the write callback reports an unknown result. Try while offline, then check the original record and repeat yes. There must still be one write. Restart and test a v1 mismatch. A conflict must remain unresolved for human review. This exercise is neither a live phone call nor cross-call recovery. Reset discards both examples.
