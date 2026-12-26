# Security Specification — DIU Course Hub

## 1. Data Invariants
- Public visitors can **read** `/meta/hub`, `/semesters`, `/courses`, `/notices`, `/resources`, `/tips`, `/links`, and `/comments`.
- Only the **verified Admin** (`email == 'irharaaya@gmail.com' && email_verified == true` OR UID listed in `/admins/{uid}`) may create, update, or delete `/meta`, `/semesters`, `/courses`, `/notices`, `/resources`, `/tips`, `/links`, or `/admins`.
- Verified signed-in users may **create** comments with `authorUid == request.auth.uid`, valid `targetType`/`targetId`, and `role == 'admin'` ONLY when `isAdmin()`.
- Only the comment author (`authorUid == request.auth.uid`) or Admin may **delete** a comment.
- Verified signed-in users may **create** `/reviews/{reviewId}` ONLY with `status == 'pending'` and `submittedByUid == request.auth.uid`.
- Only Admin or the submitter (`resource.data.submittedByUid == request.auth.uid`) may **read/list** `/reviews`.
- Only Admin may **update** or **delete** `/reviews`.
- Every document ID path variable must satisfy `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
- Notice `attachments` array is strictly bounded to `<= 12` items.
- Inline `dataContent` is strictly bounded to `<= 650000` characters (~450 KB raw file) to protect Firestore's 1 MiB document ceiling.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Notice Create**: `{ title: "Fake Exam" }` to `/notices/fake-1` -> **PERMISSION_DENIED**
2. **Student Notice Update/Pin**: Non-admin authenticated user sends `{ pinned: true }` to `/notices/ntc-midterm-2026` -> **PERMISSION_DENIED**
3. **Email Spoofing Admin**: User with `email: "irharaaya@gmail.com"` and `email_verified: false` attempts write to `/courses/crs-x` -> **PERMISSION_DENIED**
4. **Self-Privilege Escalation**: Non-admin creates `/admins/{ownUid}` -> **PERMISSION_DENIED**
5. **Comment Author Spoofing**: Signed-in user `uid-A` creates comment with `authorUid: "uid-B"` -> **PERMISSION_DENIED**
6. **Comment Role Spoofing**: Non-admin user creates comment with `role: "admin"` -> **PERMISSION_DENIED**
7. **Shadow Ghost Field on Review**: Student creates review with extra field `{ isApproved: true }` -> **PERMISSION_DENIED**
8. **Review Status Shortcutting**: Student creates review with `{ status: "approved" }` -> **PERMISSION_DENIED**
9. **Other Student Review Read**: Student `uid-A` tries to read/list `/reviews` owned by `uid-B` -> **PERMISSION_DENIED**
10. **ID Poisoning**: Admin creates `/notices/` with a 200-char ID or invalid characters `../bad` -> **PERMISSION_DENIED**
11. **Oversized Attachment Blob**: Admin writes resource with `dataContent.size() > 650000` -> **PERMISSION_DENIED**
12. **Unbounded Notice Attachments**: Admin writes notice with `attachments.size() > 12` -> **PERMISSION_DENIED**
