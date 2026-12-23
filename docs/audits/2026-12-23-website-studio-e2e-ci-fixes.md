# AVIO CLOUD — Website Studio E2E assertion corrections

**Date:** 23 December 2026  
**PR:** Pending creation  
**Branch:** `test/website-studio-e2e-state-assertions-2026-12-23`  
**Base:** `main`.

## CI findings

The same two Website Studio browser tests failed on the PR #97 and PR #98 exact-head CI runs, while TypeScript validation and the full regression suite passed.

1. After restoring revision 1, the test attempted to delete another page immediately. The native editor persists the restore asynchronously through the API and resets the dirty state. The test now waits for the explicit `Restored version 1` state before navigating to the page list and deleting the page.
2. On a revision conflict, the editor's UI intentionally displays `Save failed` while preserving the unsaved local content. The previous test expected the literal `Unsaved changes`, which does not match the error-state UI. The test now asserts `Save failed` and verifies the edited heading remains visible.

## Scope

Test-only change to `tests/e2e/website-studio.spec.ts`. No application source, API, database, migration, provider setting or production resource is changed.

## Validation

- Exact-head CI pending.
- No local checkout or browser runtime available; no local pass is claimed.
- PR must remain draft until the full CI pipeline passes.

## Safety

No production database, deployment, customer email, payment, backup or restore action occurred.
