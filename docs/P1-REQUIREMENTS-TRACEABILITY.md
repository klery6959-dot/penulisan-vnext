# PENULISAN VNEXT — REQUIREMENTS TRACEABILITY

**Version:** 1.0  
**Status:** PROPOSED — author review required  
**Parent specification:** PENULISAN-VNEXT-TECHNICAL-SPECIFICATION-v1.1.md

This matrix connects the earlier improvement review to VNext subsystems and test evidence. The 18 requirements were accepted for inclusion in the design review, but remain proposals until the author explicitly approves implementation details.

| ID | Requirement | Primary subsystem | Minimum evidence |
|---|---|---|---|
| CR-01 | Research Coverage | AI Workspace / Source Registry | Coverage report shows searched, reviewed, missing, and out-of-scope sources |
| CR-02 | Source Hierarchy | Source Registry / Canon | Conflicting sources resolve according to an explicit authority order |
| CR-03 | Fact IDs | Canon Database | Typed IDs are stable, unique, and linkable |
| CR-04 | Canon Change Management | Revision / Canon | Proposed, approved, locked, revised, deprecated states are auditable |
| CR-05 | Dependency Tracking | Relationships | A changed fact lists affected records and scenes |
| CR-06 | Approval Transaction / Synchronization | Canon Workflow | No proposed canon change is synchronized as approved without author approval |
| CR-07 | POV Knowledge Boundaries | AI Context | Context excludes facts unknown to the selected POV at that timeline point |
| CR-08 | Timeline Precision | Timeline / Canon | EXACT, APPROXIMATE, RELATIVE, UNKNOWN are stored and displayed distinctly |
| CR-09 | File Reliability | Source Registry | NOT STARTED, IN PROGRESS, VERIFIED reflect actual inspection state |
| CR-10 | Command System | MCP Gateway | Tool discovery, schemas, examples, and safe execution are available |
| CR-11 | Applicability | Canon / Research | APPLICABLE, NOT APPLICABLE, RESEARCH GAP are explicit states |
| CR-12 | PROJECT_STATE Context Recovery | AI Workspace | A compact, versioned state package resumes work without scanning every document |
| AF-01 | Spoiler Boundary | AI Context | Context package obeys project spoiler boundary |
| AF-02 | Database Format | Database / API | Records have schema version, validation, and migration path |
| AF-03 | Project Versioning | Project Intelligence | Project checkpoints and versions are traceable |
| AF-04 | Unresolved Decisions | Canon / AI Context | Unresolved decisions appear in project state and relevant task context |
| AF-05 | Fact Confidence | Source Registry / Canon | Confidence is recorded separately from factual status and source authority |
| AF-06 | Technical Acceptance Tests | QA / CI | Every subsystem has repeatable automated acceptance tests |

## Product subsystem coverage

| Subsystem | Requirement coverage | Release gate |
|---|---|---|
| Snapshot & Manifest | AF-02, AF-03, AF-06 | Verify payload hashes, manifest, counts, ordering, export |
| Integrity Auditor | CR-01, CR-02, CR-09, CR-11, AF-05, AF-06 | Read-only audit plus issue evidence and no automatic repair |
| Migration Manager | CR-09, AF-02, AF-06 | Preview, idempotent execution, interruption/resume, verification |
| Background Jobs | CR-10, AF-06 | Durable checkpoint, retry safety, item outcomes |
| Batch Operations | AF-06 | Preview and per-item outcomes; destructive gate |
| Revision History | CR-04, CR-06, AF-03 | Diff, optimistic locking, restore-as-new-revision |
| Search & Relationships | CR-03, CR-05, AF-04 | Backlinks, typed links, dependency report |
| Backup & Recovery | AF-02, AF-03, AF-06 | Verify-only and restore-to-new-project drill |
| MCP Gateway | CR-10, AF-06 | Contract tests, auth, scopes, confirmation, idempotency |
| AI Workspace | CR-01, CR-02, CR-04, CR-06, CR-07, CR-08, CR-11, CR-12, AF-01, AF-04, AF-05 | Context boundary and author approval tests |

## Approval semantics

- Accepted for design review: included in this matrix.
- Proposed: no schema or behaviour change is implied.
- Approved: only after explicit author approval of the relevant task/specification.
- Implemented: code/schema has been applied to the approved target environment and passed the defined verification checks.
- Verified: acceptance tests pass and evidence is recorded.
- Released: explicit production release approval has been granted.

Never convert a proposal into canon or implementation merely because it appears in this document.
