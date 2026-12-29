# Security Specification — Quản Lý Nề Nếp Lớp Học

## 1. Data Invariants
1. A teacher profile `/users/{userId}` can only be read, created, or updated by `request.auth.uid == userId`. Deleting profiles directly from client is denied.
2. A classroom `/classrooms/{classId}` must have `ownerId == request.auth.uid`. Only the owner can get, list, create, update, or delete it. `ownerId` and `createdAt` are immutable.
3. Every subcollection document under `/classrooms/{classId}/students`, `/rules`, and `/records` must:
   - Have `ownerId == request.auth.uid`.
   - Pass the parent Master Gate confirming `/classrooms/{classId}.ownerId == request.auth.uid`.
   - Never be created, updated, read, or deleted by another user or unauthenticated client.
4. All document IDs (`userId`, `classId`, `studentId`, `ruleId`, `recordId`) must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
5. All string fields enforce explicit `.size()` bounds matching `firebase-blueprint.json`.
6. Plaintext student passwords are never persisted; only `hasPassword` boolean is stored.
7. Timestamps (`createdAt`, `updatedAt`) are verified against `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All MUST Return `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/u1`
2. Unauthenticated list of `/classrooms`
3. Cross-user read of `/users/otherUid` by signed-in user `u1`
4. Identity spoofing: creating `/classrooms/c1` with `ownerId: "otherUid"` while authenticated as `u1`
5. Shadow field injection: creating `/classrooms/c1` with extra ghost field `isAdmin: true`
6. Immutable field tampering: updating `/classrooms/c1` to change `ownerId` or `createdAt`
7. Client timestamp spoofing: creating `/classrooms/c1` with a fake past `createdAt`
8. ID poisoning: creating `/classrooms/<200 chars or invalid chars $!>`
9. Value poisoning: updating `/classrooms/c1/students/s1` with `fullName` as a number `123` or 500-char string
10. Cross-tenant subcollection write: user `u2` writing `/classrooms/c1_owned_by_u1/records/r1` even with `ownerId: "u2"`
11. Unscoped list query: listing `/classrooms` without `where('ownerId', '==', uid)`
12. Invalid date format: creating `/classrooms/c1/records/r1` with `date: "not-a-date"`
