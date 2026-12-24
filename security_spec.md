# VibeGlobe Security Specification (Phase 0)

## 1. Data Invariants

1. **Profile Ownership**: A `/users/{userId}` document may only be read, created, updated, or deleted by the authenticated user whose `request.auth.uid == userId`.
2. **No PII Leakage**: Email addresses, phone numbers, and auth secrets are never stored in `/users/{userId}` or `/users/{userId}/blockedUsers/{blockedUserId}`.
3. **Immutable Identity & Creation Time**: On profile updates, `uid` and `createdAt` must never change, and `updatedAt` must equal `request.time`.
4. **Strict Matchmaking Bounds**: `displayName` ≤ 24 chars, `country` must be in the exact 20-code allowlist, `interests` is a list of ≤ 6 valid string tags (each validated on the allowlist), `safeMode` and `autoRequeue` are booleans.
5. **Block List Ownership & Parent Gate**: A `/users/{userId}/blockedUsers/{blockedUserId}` record may only be created, read, listed, or deleted by `request.auth.uid == userId`, must carry `ownerUid == request.auth.uid` and `blockedUserId == pathId`, and creation requires the parent `/users/{userId}` document to exist.
6. **Block Record Integrity**: `blockedUserId` cannot equal `userId` (self-blocking forbidden), `reason` must be in `['inappropriate', 'spam', 'abuse', 'other']`, `note` ≤ 280 chars, `displayName` 1..24 chars, `createdAt == request.time`. Blocked records are immutable (no `update`; only `create` and `delete` to unblock).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Cross-user profile read**: User B attempts `get /users/userA`. Expected: `PERMISSION_DENIED`.
2. **Cross-user profile hijack on create**: User B attempts `create /users/userA` with `{ uid: "userA", ... }`. Expected: `PERMISSION_DENIED`.
3. **Identity spoofing on create**: User A attempts `create /users/userA` with `{ uid: "userB", ... }`. Expected: `PERMISSION_DENIED`.
4. **Shadow/ghost privilege field on create**: User A attempts `create /users/userA` with extra field `isAdmin: true` or `role: "admin"`. Expected: `PERMISSION_DENIED`.
5. **Shadow/ghost field on update**: User A attempts `update /users/userA` adding `verified: true`. Expected: `PERMISSION_DENIED`.
6. **Immutable field tampering on update**: User A attempts `update /users/userA` changing `createdAt` or `uid`. Expected: `PERMISSION_DENIED`.
7. **Forged client timestamp**: User A attempts `create /users/userA` with `createdAt: Timestamp(2020-01-01)`. Expected: `PERMISSION_DENIED`.
8. **Oversized display name / country poisoning**: User A attempts `update /users/userA` with `displayName` of 500 chars or `country: "XX"`. Expected: `PERMISSION_DENIED`.
9. **Unbounded or disallowed interests array**: User A attempts `update /users/userA` with 12 interest tags or `["<script>"]`. Expected: `PERMISSION_DENIED`.
10. **Cross-user block list snooping**: User B attempts `list /users/userA/blockedUsers`. Expected: `PERMISSION_DENIED`.
11. **Path/field mismatch or self-block**: User A attempts `create /users/userA/blockedUsers/userA` (self-block) or `{ blockedUserId: "someoneElse" }`. Expected: `PERMISSION_DENIED`.
12. **Poisoned ID or oversized report note**: User A attempts `create /users/userA/blockedUsers/${"a".repeat(200)}` or `note` of 1,000 chars. Expected: `PERMISSION_DENIED`.
