# NEXUS V1.0 release gates

Production candidate v0.19.1. The automated suite covers pure engine workflows and validation, not full browser or managed auth acceptance.

- Verify live custom-domain sign-in, sign-out and OTP recovery with a designated test account (never reset the owner account merely for testing).
- Run a registered weekly blind draw and a City Singles qualifier/final through the actual director UI on an isolated test organization; confirm payout arithmetic and public scoreboard privacy.
- Run two physical scoring devices concurrently on different boards, then intentionally send a stale command on the same match. Verify exactly one operation persists after retry.
- Confirm round-robin league lineup and standings against approved SCD rules. Handicaps, playoffs, fixture rescheduling and official 2027 format still require configuration or implementation.
- Confirm major-event child schedules, venue capacity and conflicts against approved event information.
- Review legacy ID reconciliation and rating evidence. No official combined rating formula is adopted by this build.
- Verify role isolation against actual HTTP endpoints using separately authorized test accounts; validate backup/export and a non-production restore.
- Verify desktop, phone and tablet layouts and ensure accessibility controls work in the browser.

Do not declare V1.0 operationally accepted until each required gate has verifiable evidence. Production data must remain intact; no synthetic fixtures or identities in production.

## Additional automated acceptance

v0.21 adds a browser-local synthetic simulation runner. It does not create an organization in Neon and cannot replace live HTTP, identity, recovery or multi-device checks. Human verification is deferred while development proceeds.

## Tournament operations v0.25
Full-entry withdrawal is available in ready, unstarted matches and removes the entire entry from remaining rounds. It does not alter confirmed scoring or prescribe fee refunds or payout eligibility. Mid-match concessions and withdrawal while awaiting an opponent require a further workflow. Director summary and source labels are implemented; browser acceptance remains deferred.

## Revised scope — 9 Dec 2026
v0.27 external EDC/BullShooter identity work and v0.28 rating methodology explicitly deferred by Kevin; exclude both from V1.0 gates. Preserve existing source statistics. v0.29 adds an optional read-only visual bracket layout, selectable match nodes, cross-stage references and retained original match-card controls. Automated layout checks cover 2–128 entries; browser usability remains unverified. Continue v0.30 director controls, v0.31 internal performance analytics, v0.32 calendar, v0.33 recovery, v0.34 permissions, then operational acceptance.

## v0.30–0.32 candidate
Active tournament concessions and whole-entry withdrawals retain visit history and exclude incomplete matches from confirmed averages. Player detail logs use actual confirmed competition data. Calendar includes authorized fixtures and registrations; recurring templates generate empty, dated registration drafts with duplicate-date protection, not automatic events. Visual and live browser acceptance still pending.

## v0.33–0.34 candidate
Verified server workspace export uses SHA-256 and a consistent shared-directory lock. Validation performs isolated deserialization and full workspace replay, never a production overwrite. Full database disaster recovery is a separate acceptance gate. Administration lists active scoped memberships; owners alone may change delegated roles of non-owner/non-admin members, with expected-role concurrency checks, audit history and server-side role rechecks on writes. No production role changes were performed. Real authenticated browser and multi-account acceptance still required.

## V1.0 RC1 — 10 December 2026

Verified production baseline: v0.34.0 commit 39fd63a6ca02c9aacb4ee3aeb19042d6fe9b2949 live at 03:33:11 UTC; 75/75 automated tests passed. v0.29 visual bracket, v0.30 active concession, v0.31 match histories, v0.32 recurrence/calendar, v0.33 verified workspace backup, v0.34 existing-member delegated roles implemented. v0.27/0.28 deferred. RC1 adds a combined calendar/registration/bracket/scoring/profile/recovery regression test; build must pass to deploy.

Production Neon read-only audit: 5 shared locations, 38 boards, one workspace, zero launched new-engine competitions and zero match operations, 5 previously confirmed TOC links, zero role overrides. One workspace and shared directory were serialized and deserialized through a temporary PostgreSQL table with exact equality; temporary table dropped automatically at commit. No production records restored or replaced. Role query verified against actual existing active membership data, no roles changed.

Remaining release gates: authenticated RC1 sign-in/sign-out and recovery using designated test account; actual browser desktop/mobile/tablet flow including visual bracket and calendar; two-device transactional score/retry testing with isolated authorized test data; admin role changes and revocation with separate authorized test identities; approved City Singles and SCD league rules (including playoff tiebreak policy); full Neon disaster recovery exercise to a separately approved branch. Workspace snapshot validation is not a complete database restore. Withdrawal while waiting for an opponent and automatic tie resolution remain limited. Public HTTP verification from this session was blocked by network access; Render startup/live state is confirmed independently. Do not claim stable V1.0 acceptance until evidence is recorded.

## A1–A8 technical acceptance — RC2 candidate (10 Dec 2026)
A6 isolated Neon recovery rehearsal branch br-steep-night-bdg56hrd created from production br-empty-hall-bdmo17ob on free plan. Default compute used after custom suspend interval rejected. Workspace and shared-directory content fingerprints identical to production; audit rows 7, scoring operations 0, TOC links 5, identity claims 5, people 15, memberships 24, legacy players 35 matched. Production default branch unchanged. This is a current-state branch recovery drill, not a point-in-time restore or failover. RC2 adds actual local HTTP route tests with cryptographically signed isolated JWTs and simulated database adapter, including anonymous/foreign/role rejection, simultaneous requests, duplicate operation replay, stale version rejection, role revocation, public scoreboard privacy and backup validation. No auth bypass or test credentials configured in production. Narrow viewport CSS safeguards added; real device/browser acceptance remains outstanding. No actual competition policy approved by these tests.

### A1–A8 verified evidence (10 Dec 2026)
RC2 commit 4f767c8d865709dfd04cd8ffbd786c7d788896d9 deployed live on Render dep-dcd3k997lnhs73alq490 at 05:36:07 UTC; 79/79 tests passed. A1 local actual HTTP server and JWT validation tests plus production database and deployment audit. A2 automated tournament lifecycle, qualifier/final, blind draw, payout arithmetic and public privacy tests. A3 actual HTTP score handler against isolated simulated adapter: concurrent independent clients, identical retry returns duplicate, stale version and altered operation payload rejected. A4 automated league fixture, lineup, starting-score handicap, standings and playoff tests. A5 actual HTTP permission tests plus simulated role-revocation checks; A6 copied Neon branch br-steep-night-bdg56hrd matched original workspace and directory fingerprints and key row counts; PostgreSQL temporary copies of actual table definitions tested duplicate-operation primary key (one row), failed workspace revision update rollback (exact equality), and delegated role update/revocation. Temporary tables auto-dropped, zero persistent score or role writes. A7 narrow viewport CSS hardening and layout regression tests, not actual physical viewport testing. A8 RC2 live, not stable acceptance.

Production post-check: one workspace, five shared locations, 38 boards, five confirmed TOC links, zero match operations and zero role overrides. No production fixtures or member roles changed. Recovery rehearsal branch remains isolated and retained for review; no paid upgrade or production failover was performed. Public HTTPS probing from this session was blocked by DNS/tool access; managed Neon login/OTP and live authenticated device tests remain outstanding. Official league and City Singles rules remain unapproved; playoff tiebreak and withdrawal while waiting are known limitations. Final V1.0 acceptance remains contingent on live end-to-end evidence and policy approval, not merely passing automated tests.

## RC3 expanded sandbox
One-click, browser-local deterministic simulation runs 13 cases (five original and eight detailed); detailed reports contain fictional match results, visits, winners and league standings, and can be exported as JSON. Production records are never passed into the suite. Build executes identical scenario code; no live OTP, real multi-device or official rule acceptance is inferred.

## RC4 interactive Sandbox 2.0
User confirmed RC3 displayed all 13 passes in their browser. RC4 adds isolated seeded fictional competition generation, editable skill/consistency prior to play, legal probabilistic segment visits, board capacity and player availability, pause/resume/step/fast finish, manual takeover with total or segment entry and undo, live bracket and league standings, 100/200 competition batch stress runs. In-memory only, refresh clears state, no actual database or physical multi-device writes. Live authenticated multi-device isolated database remains a separate gate. Automated 100-case batch and 128-player run required for deployment.

## RC5 UX campaign first implementation
Founder ID corrected to NX-0000001 (same person UUID, linked identity and three memberships), unused test-owner ID moved to NX-0000008, no workspace references to either ID existed at migration. UX1–3 design tokens/navigation/home; UX4 grouped creation with zero default fee; UX5 search/readiness and explicit bulk payment recording; UX6 scoring shortcuts, Enter and focus mode; UX7 match/venue/equipment filters; UX9 directory search; UX10 month/agenda and live-first spectator cards; UX11 responsive and light error contrast; UX12 pure helper and existing regression suite. Not full campaign acceptance: multi-step wizard, league section tabs, persistent player portal, role-specific scoring permissions, bracket zoom and physical browser acceptance remain. No engine rules changed.

## RC6 UX1–UX12 second implementation
Guided steps with show-all/template alternative, explicit draft review, league section tabs, visual bracket zoom, authenticated personal player endpoint scoped to own verified NEXUS ID and active organization, member profile navigation, visible account ID, checkout dart-count retention. Existing permission model unchanged; no separate scorer/captain write role introduced. UI acceptance still requires actual browser/device checks; automated source build and engine/HTTP tests do not certify every visual interaction. Remaining UX refinements include bracket fit-to-screen/pan beyond scrolling, week/day calendar, dedicated spectator TV view, separate location subsections, richer player/team portal and full browser regression. 

## RC7 UX refinements and DOM regression
Location form grouped into venue/contact/equipment sections; calendar day/week/month/agenda; public TV mode; bracket fit-width; touch navigation simplification and checkout count reset. Build includes bundled client DOM workflow in jsdom with intercepted synthetic API requests and actual shared competition engine/validation. No production credentials, traffic or data are used by the test. DOM testing does not establish visual rendering, physical device usability or network/OTP acceptance. Separate scorer/captain roles, full team identity linkage, pan gestures and user visual acceptance remain deferred.

## RC8 live operations usability
Safe score-view polling updates only clean inputs; pending visits (including zero) are not replaced by automatic refresh, manual refresh explicitly confirms discard. Same-match version changes re-render; unrelated updates adopt data without clearing controls. Focus-mode connection status and recent visits/details, bracket expanded view, mouse drag on empty background and scroll restoration, board availability status filters and counts. Bundled DOM test simulates remote scoring and manual reconciliation plus bracket expansion. No new roles or competition policies introduced. Physical device and real network acceptance remain pending.

## RC9–12 combined candidate
Scorer delegation added (existing member, owner-only, organization-wide started/assigned match scope; no workspace writes or management commands); scoring-station interface, team roster explicit exact-name NEXUS identity links and playoff inheritance, personal team view, called-to-board queue. No actual role grants, no new competition policies, no automatic notifications, captain view read-only; per-board individual scorer grants and captain roster editing are not included. Tests cover restricted HTTP access and role revocation. Production migration adds scorer to override constraint and empty training table for next release.
