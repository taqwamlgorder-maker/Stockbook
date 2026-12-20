# StockBook Security Specification

## Data Invariants
1. Every document under `/users/{userId}` belongs strictly to the authenticated user whose `request.auth.uid == userId`.
2. PII (`email`, `displayName`) in `/users/{userId}` is strictly owner-only; `list` on `/users` is denied.
3. All write operations require `request.auth.token.email_verified == true`.
4. All `ownerId`, `uid`, `dateKey`, and `createdAt` fields are immutable after creation.
5. `createdAt` and `updatedAt` must equal `request.time` (no client-spoofed timestamps).
6. Array fields are strictly bounded (`items.size() <= 30`, `odItems.size() <= 40`), and maps are bounded (`entries.size() <= 30`).
7. Strings enforce strict `.size()` upper bounds matching `firebase-blueprint.json`.
8. Unknown/shadow keys are rejected on `create` via `hasAll` + `hasOnly` and on `update` via `affectedKeys().hasOnly(...)`.

## Dirty Dozen Payloads (Must All Fail With PERMISSION_DENIED)
1. **Cross-user read on profile**: User B reads `/users/userA`.
2. **List users scraping**: User A lists `/users`.
3. **Unverified email write**: User A with `email_verified: false` creates `/users/userA/dailyCounts/2026-12-19`.
4. **Owner spoofing on create**: User A creates `/users/userA/dailyCounts/2026-12-19` with `ownerId: "userB"`.
5. **Shadow field on create**: User A creates `DailyCount` with extra key `isAdmin: true`.
6. **Shadow field on update**: User A updates `DailyCount` modifying `isVerified: true`.
7. **Immutable field tampering**: User A updates `DailyCount` changing `createdAt` or `dateKey` or `ownerId`.
8. **Client-forged timestamp**: User A sets `updatedAt` to a past timestamp instead of `request.time`.
9. **Malformed dateKey ID poisoning**: User A writes to `/users/userA/dailyCounts/../../etc` or 1.5KB ID string.
10. **Unbounded array flooding**: User A writes `odItems` with 41 elements or `items` with 31 elements.
11. **Oversized notes string**: User A writes `notes` with 501+ characters.
12. **Type poisoning on grandTotal**: User A updates `grandTotal` to a negative number `-5` or a string `"100"`.
