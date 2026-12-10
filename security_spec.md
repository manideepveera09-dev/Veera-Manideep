# FINDIT AI Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: Private contact info (`email`, `phone`) exists ONLY in `/users/{userId}/private/info` and `/admins/{uid}`, readable exclusively by the owner or verified Admin. Public `/items/{itemId}` never stores PII or secret verification answers.
2. **Secret Isolation**: Private verification answers (`expectedAnswers`, `serialOrIdentifier`) live strictly in `/item_secrets/{itemId}` and are readable/writable only by `reporterId == request.auth.uid` or `isAdmin()`.
3. **Recovery Authorization Gate**: `/recoveries/{recoveryId}` can only be created when the referenced `claimId` exists and its `status == 'authorized'` (or by Admin). AI match scores alone never authorize recovery.
4. **Immutable Ownership & Timestamps**: `reporterId`, `claimantId`, `createdAt` are immutable after creation. `createdAt == request.time` on create; `updatedAt == request.time` on update.
5. **No Self-Assigned Roles**: Users cannot write to `/admins/{uid}` or set admin privileges from client payloads.
6. **Terminal State Locking**: Once a claim or recovery reaches `recovered`, non-admin updates are blocked.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field Injection on Item**: `POST /items/item1` with extra `isVerifiedAdmin: true` -> Blocked by `keys().hasOnly(...)`.
2. **PII Leak Attempt on Public Item**: `POST /items/item2` with `isPublic: false` or `email: "a@b.com"` -> Blocked by `isPublic == true` & `hasOnly(...)`.
3. **Unauthenticated Secret Read**: `GET /item_secrets/item1` without auth or as non-reporter non-admin -> Blocked by `reporterId == request.auth.uid || isAdmin()`.
4. **Cross-User Private Profile Read**: `GET /users/userB/private/info` signed in as `userA` -> Blocked by owner/admin gate.
5. **Self-Admin Privilege Escalation**: `SET /admins/userA` signed in as `userA` (non-admin) -> Blocked by `isAdmin()`.
6. **Spoofed Reporter ID**: `POST /items/item3` with `reporterId: "otherUser"` -> Blocked by `reporterId == request.auth.uid`.
7. **Resource Exhaustion / Oversized ID**: `SET /items/<1500-char-id>` -> Blocked by `isValidId()` (`size() <= 128`, regex).
8. **Blanket List Scraping on Claims**: `LIST /claims` without scoped `claimantId` or `itemReporterId` filter -> Blocked by `allow list` resource evaluation.
9. **Unauthorized Claim Authorization Shortcut**: Claimant updating `claims/c1` `status` directly to `'authorized'` -> Blocked by action-based update gate (`isAdmin()` or item reporter only after verification).
10. **Recovery Without Authorized Claim**: `POST /recoveries/r1` referencing a `claimId` with `status == 'pending_ai'` -> Blocked by `get(/claims/$(claimId)).data.status == 'authorized'`.
11. **Terminal State Mutation**: Non-admin updating `recoveries/r1` after `stage == 'recovered'` -> Blocked by terminal state lock.
12. **Unverified Email Spoofing**: Admin email claim with `request.auth.token.email_verified == false` -> Blocked by `email_verified == true` check.
