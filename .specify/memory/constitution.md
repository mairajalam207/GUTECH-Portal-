<!--
Sync Impact Report (temporary review note, remove before commit)
Version change: 1.0.0 → 2.0.0 (removed a mandatory provider approval step)
Principle modified: I. Security and Privacy
Section updated: Product Scope
Sections added: none
Sections removed: none
Follow-up TODO: confirm the formal ratification date.
-->

# GU-Tech Smart Portal Constitution

## Core Principles

### I. Security and Privacy

- The backend MUST authenticate each protected request and authorize the requested action and
  record using the user's role, record ownership, and assigned responsibilities. Access MUST
  be denied unless explicitly permitted.
- Students MUST be able to access only their own private records. Staff, including system
  administrators, MUST be limited to the data and actions permitted by their roles and
  assignments.
- Authentication MUST use a managed service. The project team MUST document the provider
  choice and rationale in the feature plan.
- Secrets MUST stay out of frontend code, browser-delivered assets, and public repositories.
  Development, testing, and demonstrations MUST use fictional student data.

### II. Code Quality

- Code MUST use descriptive names and modules with clear responsibilities. The project team MUST
  be able to explain key user flows and trace their authorization and data changes.
- Plans MUST justify added dependencies and abstractions in terms of a stated requirement.
  Significant design decisions and their rationale MUST be documented in the feature plan or
  project documentation so a student can maintain and explain the work.

### III. User Experience and Accessibility

- The student portal and staff dashboard MUST support their core workflows on desktop and mobile.
  Navigation MUST use clear labels, and form controls MUST have programmatically associated labels.
- Core workflows MUST be operable by keyboard, with a logical tab order and visible focus.
  Text MUST meet a contrast ratio of at least 4.5:1 for ordinary text and 3:1 for large text.
- The interface MUST show when an operation is loading and provide clear error messages that
  identify the problem and explain how to recover when recovery is possible.

### IV. Data and Reliability

- Inputs MUST be validated on both client and server. The server MUST enforce validation before
  accepting a change.
- Course registration requests and decisions, applications, complaints, their status changes,
  and in-app alerts MUST persist across sessions and service restarts.
- The backend MUST enforce allowed status transitions and prevent duplicate or conflicting
  decisions when submissions are retried or staff act concurrently.
- The interface MUST confirm a change only after it is saved and MUST clearly report failures.

### V. Testing

- Verification MUST cover the main student and staff journeys using fictional demo data. It MUST
  exercise course registration and staff decisions, application and complaint submission and
  status tracking, and delivery and visibility of in-app notifications.
- Tests MUST cover invalid inputs, unauthenticated access, access to another student's private
  record, and staff actions outside the user's role or assignment. Decision tests MUST cover
  repeated submissions and conflicting actions and verify that only a valid decision is saved.

### VI. Spec-Driven Development

- Every feature MUST follow the Spec Kit sequence of specify, clarify when needed, plan, tasks,
  implement, and verify. Work MUST be delivered in small increments that can be reviewed and
  verified independently.
- Unknown university rules MUST be marked for clarification in the feature specification.
  Tasks that depend on those rules MUST wait for confirmation from the appropriate authority.

## Product Scope

GU-Tech Smart Portal is a university Web Technologies project with a student portal and a
staff dashboard. Candidate staff roles include teachers, department staff, chairpersons,
exam office staff, and system administrators. Feature specifications MUST state the permissions
and assignment boundaries for each role they use.

The initial MVP includes the following capabilities.

- Authentication and role-based access as the foundation for both interfaces.
- Online course registration with staff approval.
- Applications and complaints with status tracking.
- In-app alerts for important updates.

Attendance, grades, teacher tools, GPA prediction, study suggestions, timetable clash detection,
and transcript requests are planned for later. The instructor allows the project team to choose
the technology stack during feature planning.

## Development Workflow

- Review the specification and any required clarifications before planning. Confirm acceptance
  criteria, role and assignment boundaries, and any policy questions that affect the feature.
- Review the plan and task list before implementation. Each task MUST trace to a requirement
  or verification need, and each increment MUST define how it will be verified.
- Before marking an increment complete, review the implementation and record the acceptance
  checks and test results, including authorization checks for any affected protected workflow.
  Resolve unmet requirements before marking the increment complete.

## Governance

This constitution governs feature specifications, plans, tasks, and implementation reviews.
Plans MUST record the applicable principles and how the feature will satisfy them. Reviews MUST
check those commitments against the implementation and verification evidence.

To amend the constitution, document the proposed change, its rationale, and its effect on
existing specifications and work in progress. The project team MUST approve the amendment
before applying it. Record the approval, update the version and amendment date, and document
any required migration steps for affected work.

Use MAJOR for incompatible changes to governance or principles, MINOR for new principles or
material expansions, and PATCH for wording changes that preserve the requirements.

**Version** 2.0.0 | **Ratified** TODO(RATIFICATION_DATE): Confirm the formal adoption date. | **Last Amended** 2026-12-13
