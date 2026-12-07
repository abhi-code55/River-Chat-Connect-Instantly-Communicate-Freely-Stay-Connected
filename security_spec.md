# Nexa AI Firestore Security Specification

## 1. Data Invariants
1. **Strict Single-Tenant Ownership**: Every document in `users`, `userSettings`, `conversations`, and `conversations/{conversationId}/messages` belongs to exactly one authenticated user (`request.auth.uid`). No cross-user reads or writes are permitted.
2. **PII Isolation**: User email addresses and profiles under `/users/{userId}` can only be read (`get`) and written by the authenticated owner; listing `/users` is completely forbidden.
3. **Master Gate Relational Integrity**: A message under `/conversations/{conversationId}/messages/{messageId}` cannot be read (`get`), created, updated, or deleted unless the parent `/conversations/{conversationId}` document exists and its `userId` matches `request.auth.uid`.
4. **Immutable Ownership & Timestamps**: `uid`, `userId`, `conversationId`, `role`, and `createdAt` can never be altered after creation. All `createdAt` and `updatedAt` fields must equal `request.time`.
5. **Verified Identity for Writes**: All create, update, and delete operations require `request.auth != null && request.auth.token.email_verified == true`.
6. **Strict Schema & Bounds**: Every string has an explicit `.size()` limit, every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), every array is bounded (`attachments.size() <= 5`), and shadow/unknown keys are blocked via `hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Profile Read**: User B attempts `get(/users/userA)` -> `PERMISSION_DENIED`.
2. **User Directory Scraping**: User A attempts `list(/users)` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Conversation Create**: User A attempts to create `/conversations/c1` with `{ userId: "userB", ... }` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Profile**: User A creates `/users/userA` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Unverified Email Write**: User with `email_verified: false` attempts to create `/conversations/c2` -> `PERMISSION_DENIED`.
6. **Orphaned Message Write**: User A attempts to create `/conversations/nonExistent/messages/m1` -> `PERMISSION_DENIED`.
7. **Cross-Tenant Message Injection**: User B attempts to create `/conversations/userAConv/messages/m2` with `userId: "userB"` -> `PERMISSION_DENIED`.
8. **Immutable Owner Tampering**: User A updates `/conversations/c1` changing `userId` to `"userB"` -> `PERMISSION_DENIED`.
9. **Client-Spoofed Timestamp**: User A creates `/conversations/c3` with `createdAt` set to a past date instead of `request.time` -> `PERMISSION_DENIED`.
10. **ID Poisoning Attack**: User A creates `/conversations/invalid id with spaces and $$$` -> `PERMISSION_DENIED`.
11. **Oversized String / Value Poisoning**: User A updates `/conversations/c1` setting `title` to a 500-character string -> `PERMISSION_DENIED`.
12. **Unbounded Attachment Array Attack**: User A creates a message with 10 attachment entries (limit is 5) -> `PERMISSION_DENIED`.
