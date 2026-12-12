# Saved puzzle progress

Sudoku, Crossword and Codeword use hybrid autosave on both the daily page and archive pages. The scoring timer continues while the player is away.

## Match Pairs (web)

Match Pairs saves matches, opening time, hints and wrong-guess penalties on this browser for guests and signed-in players, on both daily and archive pages. Drafts use the same owner/puzzle-scoped storage as grids, validate indices and unique partners before restoring, and are discarded when the question changes or the player solves/gives up. Guest drafts are not imported into accounts. Match drafts do **not** sync to accounts or other devices; the progress API remains grid-only. Blocked/full browser storage is reported without preventing play.

**Reset board** replaces the saved matches with an empty board while retaining the opening time, hints, and wrong-guess penalties.

Puzzle-specific **How to play** expands beside the board without navigation. Selection is announced, keyboard activation moves focus to the answers, and choosing an answer returns keyboard focus to the selected left item. A matched counter sits beside Submit Matches; all pairs are required before submission.

## Word Ladder (web and mobile)

The route, partially typed word and scoring metadata are saved on the device, scoped to the player and puzzle. The calendar offers **Resume puzzle** when it finds a local draft. Solving or giving up clears the draft.

## Player behaviour

- Every entry change is saved immediately to browser localStorage (when available).
- Signed-in players also sync entries to their account after 600 ms without changes. Edits made during a save are sent in a subsequent save.
- Offline/failed account saves remain locally pending. Reopening the puzzle, reconnecting, editing again, or selecting **Retry sync** retries them.
- Loading account progress completes before grid inputs appear, preventing the empty grid from overwriting an existing save. A failed load allows local play; the next sync reconciles with the server first.
- Save status distinguishes local persistence, account persistence and failures. The UI never intentionally replaces conflicting account progress without a choice.
- If another device has saved a different version, the player chooses **Use account progress** or **Keep this device’s progress**. The latter still uses a version-checked write, so a further concurrent edit causes another conflict.
- Remote completion or a changed puzzle requires reloading instead of overwriting it.
- Solving or giving up removes the local draft and clears server draft entries. The server retains a version tombstone to reject stale tabs.
- Saves are keyed by puzzle ID, so a daily puzzle can be continued from its archive page after the date changes. Existing archive scoring rules apply.
- Guest and account local saves are deliberately separate; one account never inherits another account’s entries on a shared device. Guest drafts are not automatically imported when signing in. Players wanting cross-device progress should log in before starting.
- Sudoku drafts may contain duplicate digits while a player is working. Live row/column/box conflicts are recomputed from restored entries and givens, not persisted as error flags or used to reject a save. They do not reveal correct digits or change scoring metadata.
- Admin previews do not read or write progress.

Browser storage is not permanent: clearing site data removes local drafts, private browsing can discard them, and blocked/full storage can prevent local saves. Account sync protects signed-in players once a server save succeeds. Closing a page before a pending account save finishes is protected by local storage, but those final edits might not yet be available on another device.

## Implementation

- `web/lib/usePuzzleProgress.ts`: draft validation, immediate local persistence (including device-only Match Pairs and Word Ladder), debounced grid account sync, offline retries and explicit conflict resolution.
- `web/components/puzzle-types/PuzzleShell.tsx`: loading/save status, conflict controls, completion cleanup and restored timer/penalty metadata.
- Grid components accept initial entries and report each subsequent edit, including deletions.
- Local storage key: `puzzle-progress:v1:<user ID or guest>:<puzzle ID>`. The versioned envelope contains the puzzle question, entries, timer/hint/incorrect-guess metadata, last server version and pending-sync flag.
- `backend/app/routers/progress.py`: authenticated `GET` and `PUT /api/puzzle/{id}/progress`, shared between daily and archive play. PUT requires the current version, puzzle question and validated entries. An atomic conditional update rejects stale versions and completed attempts with HTTP 409.
- `puzzle_progress`: unique `(user_id, puzzle_id)`, monotonically increasing version, question and nullable JSON entries. This is separate from scoring data in `attempts`; clients cannot reset timers, hints or incorrect guesses via autosave. Guest scoring metadata retains the app’s existing client-trust model.
- Changed puzzle questions invalidate saved entries; given cells and entry formats are validated both locally and server-side.
- The new table is created by the existing `Base.metadata.create_all` startup mechanism, including on existing installations. No destructive data migration is needed. Restart the backend on deployment.
- Account deletion removes drafts, and puzzle deletion cascades through the ORM to its drafts.

## Tests

- `backend/tests/test_progress.py`: authentication, isolation, optimistic concurrency, format/given validation, authoritative scoring metadata, changed/future puzzles, archive continuity and completion cleanup.
- `web/lib/__tests__/usePuzzleProgress.test.tsx`: local/account restore, debouncing, offline/reconnect, conflicts, account isolation, corrupt/incompatible storage, blocked storage and completion.
- `web/components/puzzle-types/__tests__/PuzzleProgress.test.tsx`: real-grid edit/restore across daily/archive pages for all three types, restored guest hints/start time and give-up cleanup.
- `web/e2e/specs/puzzle-progress.spec.ts`: 20 Playwright tests against the real backend covering all three grids, guest reload/navigation/deletions/hints/timer, separate-device account sync, offline and failed-request retries, both conflict choices and pending-draft reloads, solve/give-up cleanup with stale-device rejection, account isolation, guest penalties, invalid local drafts and blocked-storage account recovery. See `docs/e2e-coverage.md` for the targeted run command and scope.
