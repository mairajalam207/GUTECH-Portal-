# Proposed MySQL Data Model

MySQL 8.4 with InnoDB. Use UTC timestamps, server-generated IDs, and migrations plus transactional fixture inserts. Firebase stores credentials. MySQL stores application access and fictional records.

## Entities

| Table | Fields and constraints |
| --- | --- |
| `roles` | `id` primary key, unique `code`, `audience` constrained to student or staff. Seed student plus the six staff roles from the specification. |
| `permissions` | `id` primary key, unique action `code`. |
| `role_permissions` | `role_id`, `permission_id` foreign keys with a composite primary key. Missing grant means deny. |
| `user_profiles` | `id` primary key, unique case-sensitive `firebase_uid`, non-null `role_id` foreign key, `status` constrained to active or disabled, and `display_name`. Unique pair `(id, role_id)` supports role-bound assignments. A missing profile has no portal access. |
| `departments` | `id` primary key, unique `code`, `name`. Represents the demo assignment scope. |
| `staff_assignments` | `user_id`, `role_id`, `department_id`. Composite foreign key `(user_id, role_id)` references the profile's current role. `department_id` references `departments`. Primary key `(user_id, role_id, department_id)`. Fixture provisioning accepts staff roles only. |
| `student_records` | `id` primary key, `owner_user_id` and `department_id` foreign keys, fictional `summary`, `review_status` constrained to pending or reviewed, nullable `reviewed_by_user_id` foreign key and `reviewed_at`. Index ownership and department for filtered reads. Records are synthetic access-test data. |
| `auth_sessions` | `id` primary key, unique `secret_hash` (SHA-256 digest of a random 32-byte session secret), `user_id` foreign key, `firebase_auth_time` in epoch seconds, `created_at`, `expires_at`, nullable `revoked_at`. Unique `(user_id, firebase_auth_time)` prevents reusing a recent Firebase sign-in after the portal session is ended. Index `expires_at` for cleanup. |

## Fictional permission and assignment matrix

| Role | Portal experience | Explicit demo access |
| --- | --- | --- |
| Student | Student portal | `student:records:read` on owned records |
| Teacher | Staff dashboard | `staff:records:read` within assigned departments |
| Department staff | Staff dashboard | `staff:records:read` and `staff:records:review` within assigned departments |
| Chairperson | Staff dashboard | `staff:records:read` within assigned departments |
| Exam office staff | Staff dashboard | `staff:records:read` within assigned departments |
| Student affairs staff | Staff dashboard | `staff:records:read` within assigned departments |
| System administrator | Staff dashboard | `staff:records:read` within assigned departments |

Dashboard navigation follows the audience and current permissions. An account with a staff role and no assignments gets an empty staff dashboard. The matrix supplies test grants only. University permissions and assignment types remain pending confirmation.

## Invariants and changes

- Identity is mapped by the verified Firebase UID. Roles, status, and assignments come from MySQL. Reject role, status, owner, and assignment fields on browser writes. Seed provisioning uses separate database credentials and is outside the portal API.
- A role change or application account disablement removes old assignments and revokes the account's portal sessions in the same transaction. If a provider check identifies a disabled, deleted, or revoked Firebase identity, invalidate the affected portal session and deny access. A removed assignment or permission stops applying on the next affected request without revoking unrelated access. Re-enabling an account requires a fresh sign-in.
- Authorization and record reads use current database state. The review write locks the relevant active session and authorization rows plus the target record in one transaction, checks expiry at the write decision, and persists the review once. Use a consistent lock order for the review and provisioning paths. MySQL foreign keys enforce references and uniqueness. [MySQL foreign keys](https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html), [InnoDB locking reads](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html)
- Session transitions are active to expired or revoked. Keep ended rows through the recent-sign-in eligibility window. Cleanup can remove rows safely after both session expiry and the exchange window have passed.
- The initial fixtures use two departments, two students with separate records, an active account for each staff role, two department staff accounts with different assignments, an unassigned staff case, a disabled profile, and a Firebase identity without a portal profile.
