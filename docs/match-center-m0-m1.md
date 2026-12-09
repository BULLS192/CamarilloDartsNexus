# NEXUS Match Center — M0/M1 increment (2026-12-09)

## Observed baseline
- Main baseline: c4f193c0531dd4a86ae6588ebd179293208091f7.
- Organization OS already uses the Omnidite Supabase project and existing NEXUS identities, memberships and permissions.
- Read-only catalog query found 31 public nexus_* tables with RLS enabled, including competitions, seasons, matches, match sides, standings, league configs/divisions, teams and venue boards. RLS enabled does not establish policy correctness.
- Competition counts at inspection: 2 leagues, 3 weekly events. Existing TDT schema remains separate. The TDT push_delivery_config table has RLS disabled; its grants/exposure need separate read-only review; do not read configuration secrets.
- Existing role codes: owner, admin, league_director, tournament_director, captain, player, member. Do not rename or elevate live assignments automatically.
- The existing tournament director stores working tournament state in browser localStorage; it is not yet a shared transactional tournament service.
- The legacy Node server imports src/store.js, but the connector returned 404 for that path on main. Resolve/verify with a full checkout before claiming legacy server build readiness.

## Increment
- One Match Center navigation entry, Tournament and League mode switch, using existing organization-scoped permission and module checks.
- Existing league view heading retained for League Builder/Operations add-ons.
- Reuse existing competition creation path; limit tournament creation to tournament, weekly_event, special_event and league creation to league. Existing other competition records remain visible in Tournament for compatibility.
- Draft six-role scoped policy reference and tests. This is not wired into authorization; trusted server-side grants, membership scope, authenticated ownership and RLS/RPC enforcement are required before enabling new roles.
- No database writes, deployment, merge, financial action, migration or production backup performed.

## Required before M0/M1 acceptance
1. Verify full repository checkout, current deployed revision, hosting path, and working tree; create approved data backup and prove isolated restore.
2. Compare RLS policies, RPC permissions, organization ownership and membership boundaries. Verify current Owner identity through authenticated records without exposing PII. Assess TDT bridge and preserve historical identities/statistics.
3. Agree legacy admin migration explicitly (do not silently map to Owner or Director); map league_director/tournament_director to Director with respective mode scope, member to authenticated read-only legacy membership, and anonymous Viewer to explicitly published projections only.
4. Implement additive scoped assignments with organization/competition/team foreign-key validation, least privilege, audit events and restricted manager delegation. Enforce every mutation on trusted backend and database; never trust client-supplied assignments or target attributes.
5. Run npm run check, browser acceptance for each role and organization, mode isolation and existing league add-ons, draft creation and refresh, negative cross-organization/competition/team authorization checks, public privacy, and regression of TDT bridge.
6. Keep production unchanged until review and approval; verify a disposable database and preview environment.

## Subsequent delivery
M2: shared event-based X01/Cricket scoring, visit and dart inputs, checkout/bust rules, undo, match/leg completion, idempotent offline synchronization and stats.
M3: blind draws, bracket validation, board queues, payouts, pilot.
M4/M5: configurable one-offs and City Singles series/qualification.
M6/M7: multi-event board pool and conflicts for Bluebonnet, configurable league match-night operations.
M8–M10: statistics, load/recovery tests, operational acceptance. No event rule or points schedule assumed official.
