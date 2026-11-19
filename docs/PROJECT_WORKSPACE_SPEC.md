# AVIO CLOUD — Unified Client Project Workspace Specification

**Document ID:** AVIO-PRJ-001  
**Status:** Approved product direction; Phase 1 audit and Phase 2 schema review complete; Phase 3–5 application source implemented in draft PR #57 with exact-head CI passing; schema not applied; no browser verification  
**Prepared:** 19 November 2026  
**Related source of truth:** Project Master

## 1. Objective

Create one connected project-management experience shared by the AVIO CLOUD admin portal and client portal. Supabase remains the authoritative source of truth. Admin manages all client work; each client sees only that client's requests and projects.

The system supports two creation paths:
1. **Client service request:** An authenticated client selects a service in the unified Services centre, completes only service-specific questions, and submits. It appears immediately in the client's Projects area as a request awaiting review.
2. **Admin-created project:** Admin creates a project for an existing client when work was agreed outside the portal (for example, WhatsApp, email or a meeting).

Both paths converge on the same project record and delivery workflow. They must not create duplicate client profiles or disconnected project records.

## 2. Approved product decisions

- One unified Services request centre, with questions that change according to the selected service.
- For signed-in clients, identity/contact/business details are retrieved from the authenticated client profile, not re-entered as a generic lead form.
- No payment is taken when a service request is submitted.
- A submitted request is visible immediately in the client's Projects tab, clearly labelled as a **Request** and not misrepresented as approved/active work.
- Admin can review, ask for more information, prepare a proposal, and record the client's approval/decline.
- Approval activates/creates a linked project while preserving request history.
- Admin can create projects manually for existing clients.
- Admin Projects is the operational control centre and must show all requests/projects and their stages.
- Client Projects is a filtered client workspace showing only that client's records and client-visible information.
- Both sides share project status, milestones, deliverables and client-visible updates.
- Project-specific client/admin discussion is required.
- Internal notes must remain admin-only and be enforced by backend/database permissions, not merely hidden in the UI.
- Project progress is calculated from milestone completion/weights, not freely typed percentages.
- Completed projects remain visible in project history.
- Existing invoices, payments, CRM, client identity and document systems must be reused; do not create duplicate client or finance systems.
- Preserve the current AVIO CLOUD design system and portal navigation. No public marketing page redesign is part of this work.

## 3. Audit findings — live source and database

### 3.1 Existing frontend

- src/portal/views/PortalServices.tsx contains the client service catalogue and request modal.
- It currently asks for full name, business name, email and phone, even though the signed-in portal has the client profile.
- Its submit handler calls /api/design-leads or /api/management-leads; it does not create a project or a client-linked service request.
- src/portal/views/PortalProjects.tsx already displays a project selector, stage pipeline, deliverables and client approval/feedback controls.
- src/components/ProjectPipeline.tsx uses a fixed delivery-stage sequence: Planning, Design, Development, Client Review, Revisions, Testing, Launch, Completed. On Hold is handled separately.
- src/admin/AdminProjects.tsx currently fetches /api/portal/admin/projects, displays project cards and project follow-ups. It has no create/edit project controls or full management workspace.
- Admin navigation already includes Projects. No new top-level admin navigation item is required.

### 3.2 Existing server API

- Client project reads exist at GET /api/portal/projects and GET /api/portal/projects/:id.
- Client deliverable approval and feedback routes exist.
- Admin project listing exists at GET /api/portal/admin/projects.
- The inspected portal route set has no project create/update/stage/milestone/message endpoints.
- Public POST /api/design-leads and POST /api/management-leads handlers persist CRM lead records. The authenticated Services page currently sends a Bearer token, but these public handlers do not establish the required client-owned service-request relationship.

### 3.3 Existing live database

Observed with read-only Supabase inspection on 19 November 2026:

- public.projects exists, has RLS enabled, and is linked to client_profiles through client_id.
- Current projects columns: id, client_id, title, description, stage, start_date, target_delivery_date, completed_at, budget_cents, metadata, created_at, updated_at.
- public.project_deliverables exists and is linked to projects. It supports title, description, type, status, preview URL, feedback, approval metadata, due date and sort order.
- public.crm_followups already has a nullable project_id foreign key.
- public.client_documents supports client visibility and private storage metadata, but has no project link in the inspected schema.
- public.invoices belongs to a client. invoice_items currently has no project link.
- public.support_tickets and ticket_messages support client/admin conversations, but those conversations are ticket-scoped, not project-scoped.
- No dedicated project milestone, task, project-message, or service-request table was found in the inspected public table inventory.
- Existing project row mapping reads legacy metadata for category, milestones, updates and progress; progress otherwise falls back to a hard-coded stage percentage. The separate admin mapper references legacy-shaped fields that are not actual columns in the current projects schema. This needs one canonical DTO/mapper to avoid admin/client disagreement.
- Existing RLS on projects: admins manage projects; clients can select projects where client_id = get_current_client_id().
- Existing RLS on project_deliverables: admins manage deliverables; clients can view their project's deliverables and submit constrained approval/revision feedback.
- Live counts at audit time: projects 0, project_deliverables 0, management_leads 1, support_tickets 0. These are point-in-time counts, not proof of broken functionality.

### 3.4 Key architectural conclusion

Extend the existing projects and project_deliverables foundation. Do not build a parallel project system. A dedicated request record is still recommended because a request is not yet an approved project, but the request-to-project transition must be linked and idempotent.

## 4. Proposed domain model

This is a design proposal only. It is not a migration or permission change.

### 4.1 Service requests

Introduce a client-owned service_requests record (or an equivalent explicitly approved design after reviewing existing CRM conversion semantics) with:
- UUID, client_id, requested_by auth user, service key/category, title, brief and validated service-specific answers.
- Request status: submitted, under_review, needs_information, proposal_preparation, awaiting_approval, approved, declined, cancelled.
- Optional proposal/quote reference, admin assignee, timestamps and status history.
- Optional CRM lead reference only where a genuine lead relationship is required; do not create a duplicate client or an unlinked duplicate lead.
- A unique/idempotent link to the project created on approval.

The server must derive client_id from the authenticated session and must never trust a client-supplied client_id or user_id.

### 4.2 Projects

Extend existing projects additively with:
- Origin/source: service request or admin-created.
- Optional unique service_request_id link.
- Service category/type and operational priority/assignee as needed.
- Explicit project lifecycle state separate from request status.
- Keep existing client_id and all current project IDs stable.

A request is visible in Projects immediately through the request record. On approval, create or activate exactly one linked project; preserve the request and its history.

### 4.3 Milestones and progress

Introduce a relational project_milestones table rather than treating deliverables or arbitrary JSON as milestones. Suggested fields:
- project_id, title, description, status, due_date, sort_order, weight, client_visible, completed_at, created_at, updated_at.
- Milestone states: not_started, in_progress, blocked, completed.
- Weights must be positive and project weights must be normalised/validated.
- Progress = weighted completed milestone total / total milestone weight, rounded consistently.
- If a project has no milestones, show “Progress not yet configured” rather than inventing a percentage.
- Existing delivery stage remains a separate operational state; stage is not a substitute for progress.

Tasks can be a later extension. Initial release should deliver milestones first, unless source audit proves an existing task structure can safely be reused.

### 4.4 Project communication, updates and activity

Add project-scoped messages/updates with explicit visibility:
- Client-visible discussion: client and authorised admins can read/reply.
- Admin-only notes: admins only; never returned by client endpoints.
- Author identity/role, timestamps, attachment metadata and read state as required.
- Keep an append-only activity/status history for stage changes, milestone changes, deliverable approvals, file events and key administrative actions.
- Reuse Supabase Realtime only if the existing client setup supports it safely; otherwise start with authenticated refresh/polling and avoid unnecessary infrastructure.

Do not reuse ticket_messages by pretending a project is a support ticket. Support remains a separate workflow.

### 4.5 Deliverables, documents and invoices

- Keep project_deliverables for staged work and client sign-off.
- Add a project association to existing client documents if required, retaining existing client ownership and is_visible_to_client rules. Reuse the existing private storage bucket; do not create a duplicate bucket.
- Assess project association at invoice-line level rather than assuming one invoice always belongs to one project. A single invoice may cover multiple projects/services. Any link must preserve invoice/payment immutability and existing tax calculations.
- Project pages may display linked invoice summaries, but must not duplicate invoice or payment records.

## 5. Workflows

### 5.1 Client service request

1. Client opens Services.
2. Selects a service card.
3. System loads identity/business/contact fields from authenticated profile and displays them as context, not editable duplicate form fields.
4. Dynamic questions are shown for the selected service (website, custom system, management, other).
5. Client reviews and submits.
6. Server validates session, profile, service key, answers, rate limit and idempotency.
7. A service request is stored and immediately visible in client Projects with “Request submitted”.
8. Admin receives an in-app notification and sees it in the Projects Requests queue.
9. No invoice/payment is created at submission.

### 5.2 Admin review and approval

1. Admin opens request from Projects.
2. Admin can review client/profile details and submitted answers.
3. Admin can change request status, assign owner, request clarification, add internal notes, and prepare/attach a proposal or quote.
4. Client-visible clarification is sent through project/request discussion and appears in client portal.
5. Client approves/declines through an authenticated action.
6. Approval creates/activates exactly one project, linked to the original request.
7. Pricing and invoice creation remain explicit admin/finance actions; request approval must not silently charge or issue a payment.

### 5.3 Admin-created project

1. Admin chooses “New Project”.
2. Selects an existing client profile (no duplicate client creation).
3. Enters project title, service category, scope/description, stage, owner, priority, dates and initial milestones.
4. Project is saved through an admin-authorised server route.
5. Client sees the project in their Projects area with only client-visible information.
6. Admin can associate later invoices, deliverables and documents.

### 5.4 Delivery and completion

- Admin controls stage transitions and milestone/task management.
- Client sees current stage, weighted milestone progress, client-visible updates, deliverables and messages.
- Deliverable approval/revision requests remain tied to the existing deliverables workflow.
- On hold, cancelled and completed states are explicit and visible with appropriate history.
- Completed projects remain accessible as read-only history; no automatic deletion.

## 6. Admin Projects experience

Default view: Board/Kanban with separate request and delivery groupings.

Required views:
- **Board:** Requests and projects grouped by lifecycle stage.
- **List:** searchable all-record view with client, service, owner, stage, priority, created date and target date.
- **Timeline:** milestone dates and overdue/at-risk indicators (may be a later phase if the first release needs to stay small).

Required controls:
- New Project (manual creation).
- Open request/project details.
- Change stage and priority.
- Assign admin owner.
- Create/edit/reorder milestones and set weights/dates.
- Add client-visible updates.
- Reply to project discussions.
- Add admin-only notes.
- Add/manage deliverables and client visibility.
- View linked documents and invoice status.
- See audit/activity history.

Board must distinguish requests awaiting approval from approved delivery projects. Summary metrics should be calculated from live data, not hard-coded.

## 7. Client Projects experience

- Show all requests, active projects, on-hold projects and completed projects in one Projects area.
- Use filters or tabs: All, Requests, Active, On hold, Completed.
- Each card shows service/project name, request/project status, current stage, real milestone progress where configured, next milestone and latest client-visible update.
- Opening a record shows Overview, Progress/Milestones, Deliverables, Discussion/Updates, Files and linked Billing information where applicable.
- Client can post project-specific messages and respond to clarification requests.
- Client sees no internal notes, private admin-only activity, internal assignments or other clients' records.
- Service request submission should navigate to or link directly to the newly created request in Projects.

## 8. Security and integrity requirements

- Authenticated client endpoints derive client identity server-side from the validated session.
- Every client read/write is scoped to the authenticated client and checked at the API and RLS layers.
- Admin routes require current admin role; do not trust client-side role flags.
- Cross-client IDOR tests must cover requests, projects, milestones, messages, deliverables and files.
- Internal notes must have server/database-enforced admin-only visibility.
- Validate all status transitions and ownership changes on the server.
- Request-to-project conversion must be transactional/idempotent; retries cannot create duplicate projects.
- Audit stage changes, milestone changes, client approvals, admin edits and manual project creation.
- Never expose service-role keys in browser code.
- Preserve financial invariants; no payment, invoice or refund side effects on request submission.
- Keep RLS enabled on all exposed tables. Review SELECT/INSERT/UPDATE/DELETE policies independently, including UPDATE USING and WITH CHECK.
- Storage stays private and uses signed URLs after ownership/visibility checks.

## 9. Implementation phases and gates

### Phase 1 — Source and schema audit
- Confirm all current project routes, mappers, CRM conversion semantics and migrations.
- Verify complete projects/project_deliverables policies, indexes, triggers and storage rules.
- Inspect actual service lead creation and client identity resolution.
- Produce a migration design and test matrix.
- No production schema changes.

### Phase 2 — Final data contract and migration proposal
- Confirm request record and link to project.
- Confirm milestone, message/activity, document and invoice-line relationships.
- Write migration SQL in an isolated branch only after separate schema-change approval.
- Review RLS, grants, indexes, constraints and migration compatibility.
- Do not apply to production without explicit separate approval.

### Phase 3 — API and lifecycle
- Authenticated client request creation/list/detail.
- Admin request review/status/clarification.
- Idempotent request approval to project conversion.
- Admin manual project create/update/stage routes.
- Milestone, message, internal-note, activity and deliverable routes.
- No public lead funnel regression.

### Phase 4 — Admin workspace
- Board/List views, summary counts, search/filters.
- Manual project creation.
- Request and project detail management.
- Milestone/progress, communication and internal notes.

### Phase 5 — Client workspace
- Unified Services centre and dynamic questions.
- Request visible immediately in Projects.
- Project cards, detail view, milestone progress, deliverables and discussions.
- Client-only data isolation.

### Phase 6 — Finance, documents and notifications
- Link invoices at appropriate line-item granularity.
- Reuse private documents/storage and visibility.
- Add project notifications and unread state.
- No payment flow redesign without separate scope.

### Phase 7 — Verification and release readiness
- Unit/integration tests for request lifecycle and idempotency.
- RLS/API cross-client negative tests.
- Admin/client role tests.
- Stage and milestone progress tests.
- Invoice/finance regression tests.
- TypeScript, full regression suite and production build.
- Browser tests for both portals using test accounts.
- PR review and exact-head CI.
- Merge and deployment remain separate approvals; production deployment requires explicit owner authorisation.

## 10. Acceptance criteria

1. A signed-in client can submit a request without retyping known profile details.
2. Request answers are service-specific and validated.
3. A successful request appears immediately in that client's Projects area.
4. Admin sees all client requests and projects in one Projects workspace.
5. Admin can manually create a project for an existing client.
6. Approval converts a request into exactly one linked project without losing request history.
7. Client and admin see consistent stage and milestone information.
8. Progress is derived from milestone weights; no fabricated percentages.
9. Client can communicate inside the project; admin can respond.
10. Internal notes are never visible to clients, including via direct API calls.
11. Client A cannot read or mutate Client B's requests, projects, messages, milestones, deliverables or files.
12. Admin can manage all authorised project records and view activity history.
13. Existing deliverable approval, CRM, invoice, payment and support flows continue to work.
14. Service request submission does not create an invoice or payment.
15. No production migration, deployment or provider change occurs without the required separate approval.

## 11. Explicit non-goals for the first release

- Full enterprise task-management suite, dependencies or time tracking.
- Gantt critical-path scheduling.
- Client-to-client collaboration.
- Automatic billing or payment on service request.
- Replacing the existing CRM, Support Desk, Finance or Services & Subscriptions modules.
- Paid realtime, project-management or storage vendors.
- Public website changes.

## 12. Audit limitations and unresolved items

- This was a read-only source/database inspection. No authenticated browser workflow was run.
- Existing project records and deliverables were empty at inspection time, so real data lifecycle behaviour could not be demonstrated.
- Current schema has no dedicated service-request/milestone/project-message tables; exact migration shape remains to be finalised.
- The complete RLS/storage/function/index review is still required before any schema implementation.
- Existing projects and project_deliverables code has legacy JSON compatibility paths that need careful migration and regression coverage.
- Supabase migration-history repair remains deferred. Do not run migration repair, push, reset, replay or history mutation as part of this project.
- Backups remain paused. Do not configure or run backups until the owner reauthorises.
- Vercel Git auto-deploy remains disabled; no production deployment is authorised by this specification.

*End of AVIO-PRJ-001.*


## 13. Phase 1 audit completion and final data/API contract (19 November 2026)

**Status: PHASE 1 COMPLETE — READ ONLY.** This section supersedes earlier statements that the project-specific RLS, storage, function, index and trigger review remains outstanding. It does not claim an application-wide security audit or browser verification.

**Audit baseline**
- GitHub main: 27895e81423067d184f9df188c75addd0b976530.
- Supabase project: pplamrgldcnslslmhdoo, PostgreSQL 17.11.0.003, ACTIVE_HEALTHY.
- Live migration ledger: 14 records, including PM-08 and PM-09. Legacy migration-history repair remains deferred by the owner.
- Current counts: projects=0, project_deliverables=0, management_leads=1, support_tickets=0.
- No application code, database schema/data, RLS, grants, storage, Auth, provider settings, Git refs or deployments were changed.

### 13.1 Confirmed source and workflow findings

1. PortalServices pre-fills name, business, email and phone from the signed-in profile, but still requires the user to submit those generic fields.
2. The form sends a Bearer token to public POST /api/design-leads or /api/management-leads. These handlers do not run portal authentication middleware or resolve the token to a client profile. They are public lead-capture handlers, not authenticated client-request APIs.
3. Both handlers persist into management_leads, which has converted_client_id but no owning client_id. The request becomes a CRM lead, not a client-owned request or project.
4. The design endpoint's idempotency cache is process-local and expires after ten minutes. The management endpoint ignores the idempotency key sent by the form.
5. The identity resolver distinguishes the client-profile UUID (clientId) from the Supabase Auth UUID (authUserId). New endpoints must derive both from the verified server session; never accept either from the request body.
6. convert_lead_to_client_atomic is a CRM prospect-conversion operation: it reuses/creates a client profile, marks the lead won, records stage history and syncs affiliate referral state. It does not create a project or service request. Its EXECUTE ACL is postgres/service_role only. Do not reuse it for an already-authenticated client's service request.
7. Client project GET and deliverable approval/feedback routes exist. Admin Projects has an authenticated admin-only GET list. No project create/update/stage/milestone/message APIs were found.
8. Admin Projects currently lists projects and follow-ups, with no manual project-creation or project-management controls. Client Projects has no request queue.
9. The client mapper reads category, milestones and updates from legacy projects.metadata and falls back to hard-coded stage percentages. The admin mapper reads category, progress_percent, estimated_completion, milestones, deliverables and updates as if they were live columns; they are not columns in projects. One canonical project DTO/mapper is required.
10. The database stage check allows Planning, Design, Development, Client Review, Testing, Launch, Completed and On Hold. The frontend pipeline also includes Revisions. Align the database constraint and stage vocabulary before enabling that transition.

### 13.2 Confirmed database, access and storage findings

- projects columns: id, client_id, title, description, stage, start_date, target_delivery_date, completed_at, budget_cents, metadata, created_at, updated_at. client_id references client_profiles(id).
- project_deliverables is relational and references projects(id); it contains title, description, type, status, preview URL, feedback, approval metadata, due date and sort order.
- No service_requests, service_request_events, project_milestones, project_messages or project_activity table exists in the live public schema.
- crm_followups.project_id already exists and is indexed. Reuse it.
- client_documents is client-linked and visibility-controlled, but has no project_id. invoice_items has no project_id; invoices belong to clients. Do not change invoice/payment/tax logic in the first workspace migration.
- RLS is enabled on projects, deliverables, client profiles, documents and CRM leads. Project policies allow admin management and client SELECT by get_current_client_id(). Deliverable policies allow admin management, client SELECT and constrained feedback status transitions.
- authenticated has SELECT grants on projects and deliverables, not direct INSERT/UPDATE/DELETE grants. Existing writes use the server-side privileged client. Since service-role access bypasses RLS, every new API must explicitly validate role, owner, parent record and allowed fields before privileged writes.
- Client-document metadata SELECT is limited to admins or the owning client when is_visible_to_client=true. The private contracts-and-documents bucket has a read policy that also checks matching metadata, client folder and authenticated client profile. Reuse it; do not create another bucket.
- Current buckets: branding-assets (public brand assets), contracts-and-documents (private client documents), ticket-attachments (private support attachments).
- Five RLS/no-policy tables reported by the security advisor have no anon/authenticated table grants in the inspected grant snapshot; they are server-only by grants.
- Security advisor snapshot: five server-only RLS/no-policy INFO findings; four authenticated SECURITY DEFINER helper warnings; leaked-password protection disabled. No SECURITY DEFINER view finding and no anon-executable SECURITY DEFINER function were reported. Both public settings views use security_invoker=true; get_effective_tax_policy(date) is executable by postgres/service_role only. The four authenticated helpers have pinned search paths and caller-bound semantics; do not blanket-revoke them.
- Performance advisor snapshot: 64 unused-index INFO findings and 23 multiple-permissive-policy WARN findings. The PM-09 uploaded-by FK index exists; no unindexed-FK finding was returned. Do not remove indexes or consolidate policies without workload evidence and regression tests.

### 13.3 Final proposed relational contract (not migration SQL)

**A. service_requests**
- id UUID primary key; client_id UUID not null referencing client_profiles(id); requested_by UUID not null referencing auth.users(id).
- service_key and service-name snapshot; optional service_package_id for catalogue-backed management plans.
- title, brief, validated answers JSONB and answers_schema_version.
- status constrained to submitted, under_review, needs_information, proposal_preparation, awaiting_approval, approved, declined or cancelled.
- Optional assigned_admin_id referencing admin_users(id), proposal/document reference if safely reusable, submitted/reviewed/decision timestamps.
- idempotency_key required and unique on (client_id, idempotency_key).
- Do not duplicate name, email, phone or business name; display them from the authenticated profile.
- Do not create a CRM lead by default. Link an existing CRM record only when a genuine relationship exists.

**B. service_request_events**
- Append-only request status, clarification, client response and internal-note history.
- Fields: request ID, event type, from/to status, actor Auth UUID/role, body, visibility (client_visible or internal), metadata and created timestamp.
- Client reads only client-visible events for their own request. Admin reads all. Clients can append client-visible messages only; internal events are admin-only.

**C. Existing projects — additive extension**
- Preserve current project IDs and client_id.
- Add origin (client_request or admin_created), nullable unique service_request_id FK, service category/key, priority and nullable admin assignee.
- The unique service_request_id is the one-to-one idempotency link. Manual projects use origin=admin_created and no request link.
- Keep delivery stage separate from request status. Add Revisions to the allowed stage vocabulary to match the existing UI; retain current On Hold and Completed behaviour.
- Request approval and project creation must occur in one database transaction. Retried approvals return the same linked project.

**D. project_milestones**
- Relational milestones: project ID, title, description, status, due date, sort order, positive weight, client-visible flag, completed timestamp, creator/updater and timestamps.
- Status: not_started, in_progress, blocked, completed.
- Progress = completed milestone weights / all milestone weights, expressed as a percentage. With no milestones, return progressPercent=null and display “Progress not yet configured”; never fall back to stage-derived percentages.
- Validate weight changes transactionally. Keep deliverables separate; a deliverable is an output for review, not a milestone.

**E. project_messages and project_activity**
- Messages are project-scoped, authored by verified Auth UUID and role, with body, timestamp and visibility (client_visible or internal). Clients can create/read only client-visible messages on their own project. Admin can read/write both. No client update/delete of historical messages. Actor UUIDs on append-only request/project history are retained as historical identifiers without an `ON DELETE SET NULL` foreign key, because that FK would require mutating immutable history when an Auth user is deleted. Request/project parent rows use `ON DELETE RESTRICT` so history cannot be removed by cascading parent deletion.
- Activity is append-only and records project creation, stage/priority/assignment changes, milestone changes, deliverable decisions and document events. Each event has actor, type, metadata, timestamp and client-visible flag. Client endpoints never return internal events.
- Keep support tickets and ticket_messages separate.

**F. Existing documents and finance**
- Add nullable client_documents.project_id only with a composite ownership guarantee so document client_id must match the linked project's client. Keep current visibility, signed-URL checks, private bucket and path rules.
- Defer invoice-line/project association to the finance phase. If introduced later, enforce invoice client and project client match at the database layer. No invoice/payment/tax schema or logic changes in the initial workspace migration.

### 13.4 Proposed API contract

**Client routes — all require verified Bearer session and active-client role**
- POST /api/portal/service-requests: accepts service key/package, title, validated answers and idempotency key only. Derive client_id and requested_by from the verified session.
- GET /api/portal/service-requests and GET /api/portal/service-requests/:id: own requests only.
- POST /api/portal/service-requests/:id/events: client-visible clarification/reply only; never accept internal visibility.
- POST /api/portal/service-requests/:id/decision: client approve/decline only when status is awaiting_approval. Client approval creates the single linked project in the same transaction; decline preserves request history.
- Preserve GET /api/portal/projects response compatibility while adding request records or a dedicated workspace response.
- Project message/milestone reads and client-visible message creation are scoped by project ownership. Existing deliverable approval/feedback routes remain compatible.

**Admin routes — all require verified portal auth and current admin role**
- GET /api/portal/admin/projects and a request-queue endpoint for all requests.
- POST /api/portal/admin/projects: manual project creation for an existing client profile only.
- Admin request status/assignment/clarification and proposal-preparation endpoints. Admin may record a client decision received outside the portal (for example, WhatsApp) with an auditable reason; it must call the same idempotent transaction used by the client decision endpoint.
- Project update/stage/priority/assignee, milestone management, project messages, internal notes, deliverables and activity endpoints.
- Never trust submitted client IDs, actor IDs, roles, sender IDs, status transitions or visibility flags. Resolve server-side and validate parent-child ownership.

### 13.5 First migration scope and constraints

Subject to separate schema-change approval, the first migration package should:
1. Create service_requests and service_request_events.
2. Add origin/request link, service classification, priority and admin assignee fields to projects; add unique request link and indexes.
3. Create project_milestones, project_messages and project_activity.
4. Add optional project link to client_documents with same-client enforcement.
5. Align project stage constraint to include Revisions.
6. Add RLS policies, explicit grants, indexes and constraints for every new/altered exposed table; verify client/admin access matrices and storage access.
7. Preserve legacy projects.metadata reads until any existing legacy records are safely migrated and verified. The live project count was zero at this audit, but repeat preflight immediately before migration.

Do not add invoice-item project links, alter payment/tax logic, add a bucket, change Auth, repair migration history or apply this migration as part of documentation work. Migration-history repair remains deferred and backups remain paused. Production migration requires separate owner approval of exact SQL and execution plan.

### 13.6 Required verification matrix

- Missing/invalid auth, inactive client and non-client role are rejected.
- Client identity is derived from verified Auth session; spoofed client/user IDs are ignored or rejected.
- Client A cannot list/read/update Client B requests, projects, milestones, messages, events, deliverables or files.
- Admin-only routes deny client/affiliate accounts and accept only active authorised admins.
- Same client + same idempotency key returns the same request; conflicting reuse is rejected.
- Request status transitions are validated; approval is transactional and retry-safe, creating exactly one project.
- Manual project creation accepts only an existing client profile and creates no duplicate client.
- Client cannot create/read internal notes; internal content is absent from all client APIs, direct table reads and Storage metadata.
- Milestone progress matches weighted completion; no milestones yields no fabricated percentage.
- Revisions stage is accepted consistently by UI, API and database.
- Client-visible messages/activity are scoped; internal activity remains admin-only.
- Project/document client IDs must match; private Storage remains private and signed URLs are ownership/visibility checked.
- Request submission creates no invoice, payment, service activation or CRM conversion.
- Existing deliverable approval/feedback, CRM lead capture/conversion, support, invoice and payment regressions pass.
- Exact-SHA typecheck, full regression suite, production build and authenticated browser smoke tests pass before release.

### 13.7 Phase 1 exit and remaining gates

**Phase 1 is complete** for the project workspace's current source, schema, project-related RLS/grants, functions, indexes, triggers and Storage access. The current code does not yet implement the requested workflow. No authenticated browser test was performed, and zero live project records means legacy data migration behaviour must still be preflighted.

**Exit:** the isolated schema draft and read-only Supabase security review are complete. The live project has zero projects and no PM-12 objects. The SQL remains unapplied. Application API/frontend implementation, formal migration generation, production SQL execution, merge and deployment are separate approval gates; migration-history repair remains deferred.


## 14. Phase 2 schema draft status (19 November 2026)

**Branch:** `feat/pm12-project-workspace-schema`  
**SQL review artifact:** `supabase/production-rollout/pm_12_unified_project_workspace_schema.sql`

The first schema draft implements the approved Phase 2 data contract: service requests and append-only request events; additive project origin/request/service/priority/assignee fields; weighted milestones; client-visible/internal project messages; append-only project activity; same-client project/document linkage; Revisions stage alignment; and an atomic, retry-safe approval function restricted to the server service role.

The SQL uses composite foreign keys to bind the requesting Auth user to the client profile, the originating request to the same client's project, and a linked document to the same client's project. It enables RLS on every new public table. Authenticated users receive SELECT only, scoped by current admin or client ownership and visibility. No anon access or direct browser write grants are introduced. The existing project, document, invoice, payment, CRM, Storage bucket and Auth models are otherwise preserved.

**Validation completed (19 November 2026):** The SQL applied successfully to an isolated PostgreSQL 17.12 container using a synthetic baseline fixture shaped from the inspected live table definitions and constraints. GitHub Actions PM-12 validation runs #15 and #16 passed on tested commit `f6963eb94999c91acbcc128f81a20726f5de5091`. Assertions cover the origin/request consistency check, same-client project/document FK, authenticated SELECT-only and service-role approval grants, client A/client B/admin visibility across requests/events/messages/activity, rejection of cross-client/unauthorised-admin/suspended-client approvals, append-only UPDATE rejection for request events/messages/activity, sequential approval retry idempotency, and a true two-session concurrent approval race returning the same project ID while creating exactly one linked project. This validates SQL syntax and the exercised behaviours against the fixture; it does not prove parity with every Supabase Auth/RLS helper or actual production policy context.

**Not done:** no SQL was applied to Supabase, no live schema/data/RLS/grants/Storage/Auth were changed, and no authenticated browser test was performed. Read-only production security/performance advisors were run; they report baseline findings only because the PM-12 tables do not exist in production. The file remains a review artifact, not a formal timestamped migration. Formal migration generation remains blocked by the owner's deferred legacy migration-history repair decision and must use `supabase migration new` when that gate is separately resolved.

**Supabase-specific review completed (read-only):** production project is ACTIVE_HEALTHY on PostgreSQL 17.11.0.003; fresh preflight confirms no PM-12 tables/columns, no client_documents.project_id, and zero existing projects. Live get_current_client_id() and is_admin() definitions, their pinned search paths, existing project/document/deliverable RLS policies, role constraints and relevant base-table grants were checked against the draft. The SQL's explicit authenticated SELECT/service-role DML grants satisfy Supabase's post-30-Oct-2026 requirement for new public tables; no anon grants or browser writes are added. The approval function is SECURITY INVOKER and executable only by service_role. API routes must verify the real session and derive actor/client IDs server-side because service_role bypasses RLS. Three composite unique keys support same-owner FKs; a unique request link enforces one project per request. ON DELETE RESTRICT preserves audit history and linked documents, so application records should be archived rather than hard-deleted.

**Fresh production advisor baseline:** Security: 5 INFO server-only no-policy tables, 4 WARN existing authenticated SECURITY DEFINER helpers, 1 WARN leaked-password protection disabled (Free-plan limitation). Performance: 64 INFO unused indexes and 23 WARN multiple permissive policies; no unindexed-FK finding. No PM-12 tables exist in production, so these are not PM-12 findings. No Supabase branch was created because compute may incur cost and no paid resource was approved. Actual PM-12 policies cannot be run against the live database until a separately approved migration. Exact SQL and execution plan require separate owner approval.


## 14. Production schema application and application release status (19 November 2026)

**Implementation branch:** `feat/pm12-project-workspace-app`  
**Draft PR:** [#57](https://github.com/netignitespace-design/AVIOCLOUD/pull/57)  
**Validated application source SHA:** `763547378b23023951ab08bf6e5b0906cb451215`  
**Production migration:** `20261119045019_pm_12_unified_project_workspace`  
**Migration file:** `supabase/migrations/20261119045019_pm_12_unified_project_workspace.sql`

### Applied to production

- Five new tables: `service_requests`, `service_request_events`, `project_milestones`, `project_messages`, `project_activity`.
- Additive project fields for origin, linked request, service category/key, priority and assigned admin.
- Additive `client_documents.project_id` composite same-client relationship.
- RLS enabled and intended authenticated SELECT policies created for all five new tables.
- Authenticated role has SELECT only; browser DML is revoked. Server-side service_role has the required DML grants.
- Atomic approval function is SECURITY INVOKER, service_role EXECUTE only, and authenticated EXECUTE is denied.
- Production preflight confirmed zero existing project/document rows, no PM-12 object/column collisions, no duplicate client identity pairs, required helpers present and no unrecognised project stages.
- Supabase migration ledger records version `20261119045019` as `pm_12_unified_project_workspace`.

### Application implemented in source

- Authenticated service request creation and per-client idempotency.
- Server-derived client profile/Auth identity; service names are derived from the approved design catalogue or active service package.
- Client request list and safe DTOs; internal assignments, actor UUIDs and internal events are not returned by client request/message endpoints.
- Client request clarification replies and approval/decline actions.
- Atomic approval through the service-role-only PM-12 RPC, with an audited admin external-approval route.
- Client project list using canonical project mapping, milestone-weighted progress, client-visible milestones, deliverables, updates and project discussion.
- Admin request queue with request status transitions, request ownership assignment and auditable request history.
- Admin manual project creation for an existing client profile; project stage, priority and owner updates.
- Admin milestone create/update, project discussion, client-visible updates and admin-only internal notes.
- Server-only privileged writes; no service-role key in browser code.

### Validation

- AVIO CLOUD CI #44458282645 passed exact source SHA `763547378b23023951ab08bf6e5b0906cb451215`: TypeScript, existing regression suite and Vite production build.
- PM-12 isolated PostgreSQL validation #44458282639 passed the same SHA: disposable PostgreSQL 17 schema application, constraints/grants/RLS/idempotency assertions and concurrent approval retry.
- Production catalog post-check confirmed tables, columns, RLS policies, grants and RPC execution privileges. This does not replace authenticated end-to-end RLS testing.
- Security advisor returned existing findings: five server-only RLS/no-policy INFO findings, four pre-existing SECURITY DEFINER helper warnings and leaked-password protection disabled. No new PM-12 finding was reported.
- Backup script/workflow validation #44458282644 passed; encrypted backup/restore was skipped and no backup was created.
- Final PR head still requires CI rerun because migration packaging and documentation commits followed the validated application source SHA.
- No authenticated browser test has been performed.

### Outstanding

- PR #57 remains draft/unmerged and the application is not deployed.
- Authenticated client/admin browser testing remains mandatory, including client isolation, internal-note secrecy, request lifecycle, approval retry safety, manual project creation, milestone progress and project messaging.
- Project-file UI and project-linked document workflow are not implemented. Invoice-line/project association remains deferred. Notifications/realtime are not implemented.
- Legacy PM-02 migration history 0001–0013 remains unreconciled. PM-12 was separately applied and recorded via the connected Supabase migration operation, but do not run CLI `db push`, `migration up`, reset or history repair until the legacy gap is resolved.
- Backups remain paused; no backup or restore was performed. Strix remains skipped.

**Release status: NOT READY TO DEPLOY.** Database schema is applied. Complete final-head CI and authenticated browser verification, then obtain explicit merge and Vercel release approval.