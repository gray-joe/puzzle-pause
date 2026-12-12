# E2E Test Coverage

Playwright end-to-end tests live in `web/e2e/`. Playwright starts dedicated API/web servers on ports 8001/3001 and seeds only `data/e2e.db`, so archive puzzle IDs are stable across runs. Development data in `data/puzzle.db` is not reset.

Run locally (servers start automatically):

```bash
PYTHON="$(pwd)/backend/.venv/bin/python" make web-test
```

CI runs the same suite in `.github/workflows/ci.yml` (`web-e2e-tests` job).

## Puzzle types

All 24 player-facing puzzle types have dedicated archive specs. Seed archive IDs are listed for reference.

| Puzzle type   | Spec file              | Archive ID | Covered flows |
|---------------|------------------------|------------|---------------|
| word          | `word.spec.ts`         | 2          | render, validation, wrong guess, hint, solve |
| math          | `math.spec.ts`         | 12         | render, numeric input, wrong guess, hint, solve |
| ladder        | `ladder.spec.ts`       | 5          | render, inline blank editing, validation, wrong guess, hint, solve |
| choice        | `choice.spec.ts`       | 17         | render, select then check, wrong/correct option, hint, solve |
| wordsearch    | `wordsearch.spec.ts`, `wordsearch-compact.spec.ts` | 18, 37 | legacy single word; eight-word guest/account layout and counters, wrong/failed-request retention, solve/give-up locations, endpoint taps in play and path selection in results, authenticated result reload |
| word-wheel    | `word-wheel.spec.ts`   | 19         | render, mark a start and reading direction, dual inputs, Enter submit, hint, solve |
| connections   | `connections.spec.ts`  | 20, 29, 30 | stage and edit groups, reset the board with penalties intact, 2/3/5 categories, hint reload, wrong/correct submit and solve |
| order         | `order.spec.ts`        | 21         | render, reorder, wrong/correct submit, solve |
| image-tap     | `image-tap.spec.ts`    | 22         | render, tap, wrong submit, hint, successful touch at target |
| image-order   | `image-order.spec.ts`  | 23         | render, hint, drag and button reorder, wrong submit, correction, solve |
| countdown     | `countdown.spec.ts`    | 24         | render, expression building, paid total and authored hint, solve |
| clue-reveal   | `clue-reveal.spec.ts`  | 25         | render, progressive clues, wrong guess, solve |
| image-word    | `image-word.spec.ts`   | 26         | render, enlarge image, retry after a load error, wrong guess, solve |
| numgrid       | `numgrid.spec.ts`      | 6          | render, numeric input, hint, solve |
| match         | `match.spec.ts`        | 7          | pairing, wrong/correct submit, keyboard focus, draft and timer restoration, saved board reset with hint and timer intact |
| scrabble      | `scrabble.spec.ts`     | 11         | render, modifiers, hint, solve |
| chess         | `chess.spec.ts`        | 27         | mobile board width, wrong move, hint, mating move |
| word-ladder-v2 | `word-ladder-v2.spec.ts` | 28       | row editing/focus, desktop/mobile letter alignment, realtime/final-link feedback without attempts, guest alternative route/results, snapshot labels, redundant final word/scoring |
| crossword     | `crossword.spec.ts`    | 31         | render, typing/direction, submitted error cells and edit cleanup, hint, solve |
| codeword      | `codeword.spec.ts`     | 33         | render, given letters, shared codes, unused letters/erasure, invalid-word highlights and edit cleanup, hint, solve, alternative solution |
| canvas        | `canvas.spec.ts`       | 36         | render scene, wrong answer, hint, solve, alternative answer |
| number-square | `number-square.spec.ts`| 35         | render, givens, arrow keys, wrong guess, hint, solve |
| word-square   | `word-square.spec.ts`  | 34         | render, mirrored letters, invalid-word guess, hint, solve, alternative solution |
| sudoku        | `sudoku.spec.ts`, `sudoku-conflicts.spec.ts` | 32 | render, read-only givens, typing/arrows, submitted feedback, guest/account live duplicate descriptions and correction/deletion, draft restore without attempt requests or penalties, hint, solve |

Specialized builder save/reload flows are independent tests in `admin.spec.ts`, so one builder failure does not prevent the remaining builders from running.

## App areas

| Area | Spec file | Notes |
|------|-----------|-------|
| Landing page | `landing.spec.ts` | Guest calendar and login prompt |
| Appearance | `theme.spec.ts` | Dark default, keyboard switching, theme persistence, and a saved theme before hydration |
| Login | `login.spec.ts` | New/existing user login, invalid email |
| Daily puzzle | `puzzle.spec.ts` | Solve, hint, give up, scoring |
| Guest play | `guest.spec.ts` | Daily and archive completion, hints, calendar navigation back to saved guest results |
| Puzzle lifecycle | `puzzle-lifecycle.spec.ts` | Exact daily/archive penalties, multi-hint scoring, reload persistence, guest give-up persistence, failed requests/retries, rapid-tap single completion |
| Saved progress | `puzzle-progress.spec.ts` | All three grids: guest reload/navigation, entry deletion, hints/start time, cross-device account sync; offline/retry recovery, both conflict choices, unsynced drafts, completion cleanup/stale writes, account isolation, guest scoring, invalid drafts and blocked storage |
| Archive list & play | `archive.spec.ts` | Listing, solve, hints, prior results |
| Account | `account.spec.ts` | Stats, edit name, logout, delete account |
| Leagues | `leagues.spec.ts` | List, standings, create/join/leave/delete |
| Admin | `admin.spec.ts` | Access control, dashboard, CRUD, builders, preview, tables |

## Saved progress

`puzzle-progress.spec.ts` contains 20 tests using seeded Crossword (31), Sudoku (32) and Codeword (33). The cross-device fixture creates a separate browser context with only authentication cookies copied; it never copies localStorage. Saves, restores, conflict detection, scoring and completion use the real backend. Failure scenarios selectively abort requests or return HTTP 503; reconnect coverage uses Playwright's offline mode.

Tests have unique accounts, do not mutate the shared seeded puzzles, and can run in parallel. Assertions wait for save acknowledgements, backend state or hydration cleanup instead of fixed sleeps. These tests run automatically in the existing Chromium CI project.

Run only this suite (dedicated servers start automatically):

```bash
PYTHON="$(pwd)/backend/.venv/bin/python" make web-test ARGS='e2e/specs/puzzle-progress.spec.ts'
```

As with the full suite, startup seeding recreates only `data/e2e.db` before running. Autosave browser coverage currently exercises archive pages; it does not change the shared daily puzzle to simulate a daily-to-archive date rollover.

## Live Sudoku conflicts

`sudoku-conflicts.spec.ts` covers guest/account typing, accessible duplicate descriptions
on editable cells and givens, arrow navigation, deletion/correction, reload restoration,
unchanged penalty metadata and no automatic attempt requests. Unit/component tests in
both clients cover row-only, column-only and box-only conflicts, overlapping groups,
non-conflicting wrong digits, restored guest/account drafts, and separation from submitted
errors. Complete conflicting boards remain submittable. Mobile tests also check changed
announcements and accessible keyboard hints; physical VoiceOver/TalkBack and native
keyboard behavior still need a device smoke test.

## Compact wordsearch

`wordsearch-compact.spec.ts` uses seeded eight-word Wordsearch (37), appended without
changing existing seed IDs. It checks mobile-width two-column layout, 44px fields,
Submit proximity to the board, desktop/narrow large-text layouts, page overflow,
entered counts, guest/account wrong and
503 retry retention, highlighted solution selection, give-up, and account result reload.
The legacy single-word fixture (18) remains covered in `wordsearch.spec.ts`. Unit tests
in both clients cover all eight directions, overlapping/repeated occurrences, malformed
or unlocatable words, and daily/archive retry behavior on web. Native layout, keyboard,
font scaling and screen-reader behavior still need real-device smoke testing.

## Known gaps

These areas are intentionally not covered by Playwright today:

- **Static pages**: `/support`, `/privacy` (content-only pages with no interactive flows).
- **Connections daily puzzle**: archive coverage exists; daily-play flows for connections are only indirectly exercised via guest/admin paths.
- **Other browser engines and real devices**: CI and local config use mobile Chromium (Pixel 7 emulation), not WebKit or physical devices. Image-tap uses an even-sized 400 × 800 mobile viewport for its exact-coordinate solve test.
- **Full-document Back navigation**: Match draft coverage verifies inline help, reload, and client-side navigation to Archive followed by browser Back. An exploratory full-document navigation to `/how-to-play` followed by Back stalled at the saved-progress loading state under the Next.js dev server; production behavior for that path remains unverified.
- **Broader integration**: authoring-to-non-admin-play journeys, pagination boundaries, authentication error recovery, and systematic accessibility checks remain gaps.

Seeded image-tap and image-order puzzles use local SVG assets, avoiding missing or external image dependencies. Image-tap currently checks exact four-decimal coordinate strings, not a tolerance radius.

When adding a new puzzle type, follow the existing per-type spec pattern and add a seed entry in `backend/seed_dev.py` so archive IDs remain deterministic.
