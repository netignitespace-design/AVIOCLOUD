# AVIO CLOUD — Unified Client Project Workspace Specification

**Document ID:** AVIO-PRJ-001  
**Status:** Approved product direction; architecture audit completed in part; implementation not started  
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
