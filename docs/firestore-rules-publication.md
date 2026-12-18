# Firestore rules publication (MNT-001)

The approved baseline is `scripts/firestore-rules-baseline.rules` plus its JSON metadata.
Historical snapshots are retained for reference only and are not accepted by the policy.
The bootstrap references the verified run 50148493934, attempt 1, on main at
6e3d8c0bbaf3e71effb1d39c276e2834a5812516. Its ruleset ID was not available in the
historical evidence; a new publication is blocked until a read-only verification and
promotion record the live ruleset ID.

## Authorized operating sequence

1. Review and merge the maintenance separately. This workflow no longer runs on push.
2. With explicit approval, dispatch **Deploy verified Firestore receipt rules** on main
   in `verify` mode. It reads the live release and must match the reviewed rules.
3. After the entire run succeeds, download the `firestore-baseline-RUN-ATTEMPT` artifact.
   Inspect both files; compare the run, source commit, hash and ruleset ID with the
   verification evidence. Copy only these files into `scripts/` in a dedicated PR.
4. Run `npm run test:rules-policy`, `npm run format:check`, and the normal CI gates.
   The CI evidence check validates the source commit and exact successful run attempt.
   Merge the promotion only with approval. No publication is triggered by this merge.
5. For subsequent rule changes, review and merge the intended source first. Explicitly
   authorize a dispatch in `publish` mode on current main. After success, repeat steps
   3–4 before publishing another version. A pending promotion never permits another
   release update. Avoid merging another rules change until promotion is complete.

## Failure and recovery

Do not edit the baseline to match an unexplained live divergence. Stop and investigate.
If the intended rules are already live but the baseline is old, a `verify` dispatch on
that same reviewed source can produce a recovery candidate without writing the release.
Review the provenance and incident before authorizing promotion. If main has moved to
another rules version, stop; recovery needs a separately reviewed plan.

The candidate is not approved by artifact creation alone. The exact run attempt must
complete successfully and the dedicated PR must be reviewed. GitHub evidence or source
history unavailable means fail closed. Do not use credentials or administrative scripts
for offline tests. No automatic rollback is attempted after a failed release update.

The workflow serializes its own executions and checks current main and live release
before updating. It cannot guarantee atomic exclusion of Firebase Console edits in the
interval between the last read and PATCH. Avoid external rule changes during publication.
The baseline hash covers LF-normalized, trimmed source, not raw bytes. The historical
bootstrap has no ruleset ID until the first verification and promotion. The workflow
uses existing service-account permissions; verify mode issues only GET requests to the
Rules API, but does not create a new read-only IAM identity.

No branch protection or repository settings are changed by this maintenance. Human
approval remains an operational requirement. The Pages push workflow ignores baseline-only promotions; its PR validation and
other push behavior are unchanged. Merging the initial maintenance can still trigger Pages.
