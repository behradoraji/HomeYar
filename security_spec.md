# HomeYar Security Specification & Adversarial Test Plan

## 1. Data Invariants
1. **Strict Ownership & Home Membership**: Every sub-resource (`/homes/{homeId}/*`) belongs to a valid existing `/homes/{homeId}` document whose `memberUids` array (`<= 30`) includes the caller's `request.auth.uid`.
2. **PII Isolation**: User email and phone numbers live inside `/users/{userId}/private/info` and are strictly readable/writable ONLY by `request.auth.uid == userId`. Family member profiles in `/homes/{homeId}/members/{memberId}` do NOT store unguarded PII accessible to arbitrary signed-in users.
3. **Strict RBAC Enforcement**:
   - Creating/deleting a home or changing `ownerId` / `memberUids` / `adminUids` (except controlled invite redemption or owner/admin edits) is locked to the home owner/admins.
   - Deleting records in `assets`, `maintenance`, `transactions`, `budgets`, `bankCards`, `documents`, `utilities`, `serviceTypes`, `warehouses` is strictly restricted to `owner` / `admin`.
   - Updating a task's `isCompleted` state is restricted to the assigned user (`assignedToMemberUid == request.auth.uid`), `'all'`, or home admin restoring from archive.
4. **Path ID & Payload Boundary Guards**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and all strings/lists enforce explicit upper bounds.
5. **Immutable Audit Fields**: `ownerId` and `homeId` cannot be reassigned by non-owners after creation.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Identity Spoofing on User Profile**: Creating `/users/victim_uid` while signed in as `attacker_uid`.
2. **PII Blanket Scrape**: Reading `/users/victim_uid/private/info` as another signed-in user.
3. **Self-Assigned Admin Escalation**: Updating `/homes/h1/members/m2` as `member` to set `role: "owner"` or adding self to `adminUids`.
4. **Shadow/Ghost Field Injection**: Creating `/homes/h1/tasks/t99` with an undeclared field `isAdminOverride: true`.
5. **Orphaned Record Injection**: Creating `/homes/non_existent/shopping/s1`.
6. **ID Poisoning**: Creating `/homes/h1/assets/invalid$id_with_1500_chars...`.
7. **Unauthorized Home List Query**: Executing `list` on `/homes` without filtering `memberUids` containing `request.auth.uid`.
8. **Non-Admin Financial Tampering**: Non-admin member updating or deleting `/homes/h1/transactions/tx1`.
9. **Non-Admin Budget Override**: Non-admin member modifying `/homes/h1/budgets/b1`.
10. **Non-Assignee Task Completion**: Member B attempting to mark a task assigned exclusively to Member A as `isCompleted: true`.
11. **Invite Escalation**: Creating `/invites/EVILCODE` for a home where the caller is NOT an admin/owner.
12. **Member Enumeration Cross-Home**: Signed-in outsider attempting to read `/homes/other_home/members/m1`.
