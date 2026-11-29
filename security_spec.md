# SilenceFlow Firestore Security Specification

## 1. Data Invariants
1. **User Isolation (PII Protection)**: A user profile at `/users/{userId}` can only be read, created, or updated by `request.auth.uid == userId` with a verified email or valid authenticated session. No cross-user listing of `/users` is permitted.
2. **Project Ownership**: Every document in `/users/{userId}/projects/{projectId}` MUST have `ownerId == userId == request.auth.uid`, valid ID format (`^[a-zA-Z0-9_\-]+$`), bounded string sizes, and server-validated `createdAt`/`updatedAt` timestamps.
3. **Preset Ownership**: Every document in `/users/{userId}/presets/{presetId}` MUST belong strictly to `userId` (`ownerId == request.auth.uid`) with bounded payload sizes.
4. **Remote Config Read-Only**: `/remoteConfig/{configId}` is readable for app flags/banners and strictly non-writable by clients.
5. **Immutable Identity & Creation Time**: On updates, `uid`, `ownerId`, `id`, and `createdAt` must remain unchanged, and only explicitly allowlisted keys may be modified.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/users/userA/projects/proj1`.
2. Unauthenticated write on `/users/userA/projects/proj1`.
3. Cross-user read: `userB` reads `/users/userA`.
4. Cross-user list: `userB` lists `/users/userA/projects`.
5. Identity spoofing on create: `userA` creates `/users/userA/projects/p1` with `ownerId: "userB"`.
6. Shadow field injection on create: `userA` creates `/users/userA` with extra `isAdmin: true`.
7. Oversized ID poisoning: `userA` creates `/users/userA/projects/<200-char-invalid-id!>`.
8. Oversized payload DoW: `userA` creates project with `name` > 120 chars or `payloadJson` > 750KB.
9. Timestamp spoofing on create: `userA` sets `createdAt` to client string instead of `request.time`.
10. Immutable field mutation on update: `userA` updates project `createdAt` or `ownerId`.
11. Unallowlisted key mutation on update: `userA` updates `schemaVersion` alongside `extraField: 1`.
12. Client write to `/remoteConfig/studio` (must always be denied).
