# NEXORA Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default-Deny Catch-All**: No read or write is permitted outside explicitly hardened match blocks.
2. **Owner Isolation**: Every user profile, PII document, alert, holding, and order is strictly scoped to `request.auth.uid == ownerId` with `request.auth.token.email_verified == true`.
3. **PII Isolation**: User email and contact details live exclusively inside `/users/{userId}/private/info` and are readable only by the owner or verified admin.
4. **Privilege Escalation Prevention**: Users cannot assign `plan: 'business'` or `isPro: true` arbitrarily on profile creation without going through verified activation rules, nor can they create documents in `/admins/{uid}`. Admin access checks `/admins/{uid}` OR verified runtime admin email (`kianroodaki@gmail.com` with `email_verified == true`).
5. **Immutable Identity & Timestamps**: `ownerId` and `createdAt` cannot change after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Bounded Arrays & String Lengths**: Every string enforces `<= maxLength`, every document ID satisfies `isValidId()`, and `watchlistIds` is capped at `<= 30` elements.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/users/user1` -> PERMISSION_DENIED
2. Cross-user read of `/users/victimUid/private/info` -> PERMISSION_DENIED
3. Unverified email user (`email_verified: false`) writing `/users/u1` -> PERMISSION_DENIED
4. Spoofed `ownerId` in `/users/u1/alerts/a1` (`ownerId: "victim"`) -> PERMISSION_DENIED
5. Shadow ghost field (`ghostAdmin: true`) in `/users/u1` create/update -> PERMISSION_DENIED
6. Oversized 2KB document ID in `/users/u1/holdings/<2000chars>` -> PERMISSION_DENIED
7. Unbounded `watchlistIds` array with 35 items (`size() > 30`) -> PERMISSION_DENIED
8. Client-spoofed timestamp (`createdAt != request.time`) on `/orders/o1` -> PERMISSION_DENIED
9. Non-owner listing `/orders` without `ownerId == request.auth.uid` -> PERMISSION_DENIED
10. Updating an immutable `invoiceId` or `ownerId` on `/orders/o1` -> PERMISSION_DENIED
11. Self-escalation creating `/admins/attackerUid` -> PERMISSION_DENIED
12. Invalid `targetPrice` (`<= 0` or string) in `/users/u1/alerts/a1` -> PERMISSION_DENIED
