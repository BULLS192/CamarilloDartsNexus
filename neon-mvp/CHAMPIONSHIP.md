# SCD City Singles Championship engine (2027)
Dedicated, SCD-only module; existing generic competition state and public listings are untouched. The initial 17 event references are the official public-calendar records as of Dec 18, 2026. Scheduled/open events automatically follow calendar amendments; active events require explicit adoption, and historical records stay locked.

## Workflow
Open City Singles Championship from the SCD NEXUS header. Rules & policy starts with organizer-confirmed rounding and the tie policy. Select a qualifier; open registration, search the permanent NEXUS directory (the existing directory supports creating profiles), check players in, record actual $10 receipts or verified full-entry coupons, and sponsor receipts including $0. Self-registration is available to SCD members; a director can enter other permanent NEXUS players. No online funds are moved. Only checked-in paid players launch qualifiers; final entry is free and restricted to qualified players.
Lock roster; choose groups and advancement per group for 8+ players. Groups are balanced and drawn randomly; all 3 legs are recorded in order. Scores can be entered dart by dart on a tablet or recorded as individual leg winners. Rank by total legs won. The confirmed default tie rule is head-to-head (among all players tied on total legs, compare legs won in their mutual matches) then director-recorded playoff order. Tie policy may change for future events, but started events use the locked policy. Group cutoff ties require explicit resolution. 4–7 players use double elimination with a grand-final reset if necessary. 8+ use single elimination with a third-place match for exact payouts/qualification. Knockout is best of three, in the same game sequence as groups.
After the bracket and third-place match are complete, finalize results, record money paid to recipients, then close and reconcile. Qualification locks on finalized results; one slot 4–7, one per eight players 8+, maximum three. Final registration cannot open while qualifiers remain unfinished; cancel unheld qualifiers explicitly. Final prize is the recorded closed-qualifier reserve plus received sponsor money minus actual trophy expense, to the winner.

## Payout and accounting
Workbook Rev 1 and organizer confirmation: $10 entry, 20% entry-fee reserve only, 100% actual sponsor funds to qualifier prize pool, 60/40 under eight, 50/35/15 under 16, 50/30/15/5 for 16+ with a $10 minimum fourth. If the minimum binds, the remaining purse is divided in 50:30:15 proportions so awards cannot exceed receipts. Organizer confirmed that the dollar rounding remainder is carried to the December championship fund. Formula extends beyond the workbook's 32-player table up to the bracket limit of 128. It tracks payment receipt/reversal and payout confirmation; no banking/payment processor integration.
Finals trophy expense is input separately; no speculative sponsor receipts. The schedule lists advertised added amounts (unknown is not zero); actual receipt must be confirmed before launch.

## Persistence and testing
Dedicated state table / operations audit, revision compare, transactional per-organization serialization, operation idempotency; no generic tournament writes. App role cannot update/delete the operations ledger. Existing NEXUS authentication and SCD membership; owner controls season policy, tournament director controls event operations, members can register themselves.
Run node --test championship.test.mjs championship-route.test.mjs. Test fixture players are fictional and not written to production. 

## Live operation and rehearsal (rc.24)

Open Space City Darts → City Singles Championship → Run complete demo. Eleven fictional
checkpoints use the same engine locally in browser memory. They do not issue championship
API writes or create player profiles; remaining demo fixtures use synthetic leg results.
Step 4 shows a single dart entered and allows actual touch scoring. Exit demo returns to
the production season. The final checkpoint runs three additional simulated qualifiers,
cancels unused demo-only events and finishes a four-player final.

Public page: /city-singles. No login is needed to request registration or view calls,
standings, bracket or results. Directors verify a permanent player ID (or create a
directory profile without a login). Director assignment generates an expiring-by-match
tablet capability in the link fragment. Only that match's scoring commands are allowed;
reissuing or completing the match revokes the old capability. Scores are confirmed per
leg. All public writes are revision-checked and separately audited with keys redacted.
Live editing permits explained corrections and invalidates dependent played or assigned
matches when their participants change. Results can be reopened only after reversing
payout records. Closed results remain locked. Calendar listings are authoritative for
scheduled/open events; started events display amendments for explicit director adoption.

Tablet demonstration: /city-singles?demo=tablet; score all three games yourself with no writes. Tablet mutations use per-match optimistic revisions so scoring separate boards does not conflict. Before launch the default board count follows enabled soft-tip venue boards, unless the director overrides it.


## Revised December workbook (rc.25)
The consolidated Event Hosts worksheet supplies eight confirmed host assignments for
scheduled/open events; blanks remain unassigned. Directors may edit hosts, and existing
explicit host choices are preserved. No survey emails are imported. A $10 coupon counts
as a paid entry, not cash; the prize pool stays nominal, and the net remittance is cash
received plus bar added money minus prizes. Negative balances require recording the
director's advance before payout, then reimbursement by SCDA. Treasury acknowledgment
can be recorded after closing. The confirmed rounding reserve is still included in the
December championship fund; closed qualifier balances include coupons and rounding.
No money moves automatically. Coordinator CSV reports include the bracket results,
entrants, cash reconciliation and payment status, with spreadsheet formula escaping.

The graphical bracket aligns winner feeds, separates the losers lane, identifies byes,
grand final and conditional reset, and shows a third-place playoff placeholder. Group
rank tiers seed the knockout (winners before runners-up), with same-group rematches
minimized within those tiers. /city-singles?demo=bracket provides a read-only local
rehearsal for each field size from 4 to 32, including simulated completion. First-leg
scoring records the actual coin toss winner; subsequent cork options use the loser of
leg one and loser of the original toss. The final remains subject to established
finals rules since the workbook's finals sheet has no new rules. The existing
three-slot cap remains pending clarification of the new workbook's one-per-eight rule.
