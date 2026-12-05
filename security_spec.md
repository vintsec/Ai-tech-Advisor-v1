# Firestore Security Specification — AI Tech Stack Advisor Query Log

## 1. Data Invariants
1. **Queries Only (No AI Answers):** Every document in `/user_queries/{queryId}` MUST contain strictly the 5 allowlisted keys: `queryText`, `source`, `charCount`, `sessionId`, and `createdAt`. Any extra field (such as `answer`, `response`, `isAdmin`, or `email`) MUST be rejected.
2. **Immutable Records:** Documents in `/user_queries/{queryId}` are append-only (`allow update: if false;`). Historical user queries cannot be altered after creation.
3. **Strict Temporal Integrity:** `createdAt` MUST equal `request.time` (server timestamp). Client-forged timestamps MUST be rejected.
4. **Admin-Only Analysis Access:** `get`, `list`, and `delete` on `/user_queries/{queryId}` are strictly restricted to verified admins (`exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or verified bootstrap admin email `vinay.wagaralkar@gmail.com` with `request.auth.token.email_verified == true`).
5. **Path & Size Hardening:** Document IDs (`queryId`, `adminId`) must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`. `queryText` must be a non-empty string `1..4000` characters, `charCount` must match `queryText.size()`, `source` must belong to `['custom', 'starter_prompt', 'example_scenario']`, and `sessionId` must match `^[a-zA-Z0-9_\-]+$` (`8..64` chars).
6. **Privilege Escalation Prevention:** `/admins/{adminId}` forbids all client `create`, `update`, `delete`, and `list` operations.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field / Answer Injection:** Creating a `user_queries` doc with an extra `"answer": "Use Postgres"` field.
2. **Oversized Denial-of-Wallet String:** Creating a `user_queries` doc with `queryText` of 5,000+ characters.
3. **Empty Query String:** Creating a `user_queries` doc with `queryText: ""`.
4. **Invalid Source Enum:** Creating a `user_queries` doc with `source: "injected_bot"`.
5. **Mismatched `charCount`:** Creating a `user_queries` doc where `charCount` is `"12"` (string) or does not equal `queryText.size()`.
6. **Client-Forged Timestamp:** Creating a `user_queries` doc with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
7. **Poisoned Document ID:** Creating a `user_queries` doc with ID containing spaces, slashes, or length > 128 chars.
8. **Malformed `sessionId`:** Creating a `user_queries` doc with `sessionId: "<script>alert(1)</script>"`.
9. **Unauthorized Read / Scraping (`list`):** Unauthenticated or non-admin signed-in user attempting to `list` or `get` `/user_queries`.
10. **Unverified Admin Email Spoof:** Authenticated user with `email: "vinay.wagaralkar@gmail.com"` and `email_verified: false` attempting to read `/user_queries`.
11. **History Tampering (`update`):** Even an authenticated admin attempting to `update` an existing `user_queries` document.
12. **Self-Assigned Admin Escalation:** Signed-in non-admin user attempting to `create` `/admins/{theirUid}` with `{ role: "admin" }`.
