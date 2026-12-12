# Puzzle Pause — App Specification

## Overview

Puzzle Pause presents a daily puzzle and an archive of word, number, image,
and logic puzzles, with scoring, accounts, and mini leagues. The implemented V2
web app replaces the historical C/htmx stack with a FastAPI JSON backend and a
server-rendered Next.js/React frontend. This document describes current behavior;
Postgres migration and native mobile clients remain future work.

**Domain**: puzzlepause.app

**Status**: Working specification for the implemented web app and shared API.
The puzzle catalogue, authoring workflows, validation rules, and scoring below
reflect the current repository, including Sudoku, Codeword, Word Square, Number
Square, Canvas, and the enhanced crossword/codeword builders. Mobile remains a
separate client plan; web support does not imply mobile support for every type.

This is the maintained, version-controlled app specification. Historical V1/V2
and mobile planning notes may exist locally under the git-ignored `tmp_docs/`
directory; they are not the authoritative specification for current web behavior.

- [Project setup and development](../README.md)
- [End-to-end coverage matrix](e2e-coverage.md)

## Tech Stack

| Layer      | V1           | V2                                 |
| ---------- | ------------ | ---------------------------------- |
| Backend    | C + mongoose | Python + FastAPI                   |
| Frontend   | HTML + htmx  | Next.js + React                    |
| Database   | SQLite       | SQLite → Postgres (migration path) |
| Mobile     | —            | Expo (React Native) — future       |
| Deployment | fly.io       | fly.io                             |
| Email      | Resend       | Resend                             |

## Architecture

The backend is a **pure JSON API** — it serves no HTML. All rendering is
handled by Next.js, which can pre-render pages server-side (SSR/SSG) for fast
initial loads and hydrate them on the client for interactivity.

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Next.js    │────▶│  FastAPI    │────▶│  SQLite /   │
│  (web)      │     │  JSON API   │     │  Postgres   │
└─────────────┘     └─────────────┘     └─────────────┘
                          ▲
┌─────────────┐           │
│  Expo       │───────────┘
│  (mobile)   │
└─────────────┘
```

Both the web and mobile clients consume the same API. No HTML is ever returned
from FastAPI endpoints.

## Core Features

All v1 features are carried forward. Changes and additions are noted.

### 1. Daily Puzzle System

- One puzzle is scheduled per calendar date; dates are unique in storage.
- Today's puzzle is selected using **Europe/London** local date (midnight
  rollover, accounting for daylight saving), not a fixed 09:00 UTC release.
- Puzzle types (v1 carried forward):
    - **word** — word puzzles (anagrams, scrambles, missing letters)
    - **math** — equations, number sequences, arithmetic
    - **ladder** — word ladder; fill in the missing step(s) in a sequence
    - **choice** — multiple choice with lettered options
    - **wordsearch** — find the hidden word
- New interactive puzzle types (v2):
    - **order** — drag items into the correct sequence
    - **match** — select a left item, then its partner on the right
    - **connections** — group items into categories
    - **image-tap** — tap/click a region of an image to answer
    - **image-order** — drag image tiles into the correct arrangement
    - **image-word** — identify an image with a text answer
    - **numgrid** — fill a missing number in a grid
    - **scrabble** — find a word and its score using a board, modifiers, and rack
    - **word-wheel** — solve one word per letter wheel
    - **countdown** — combine supplied numbers/operators to reach a target
    - **clue-reveal** — identify an answer from progressively revealed clues
    - **chess** — find a mating move from a FEN position
    - **word-ladder-v2** — connect two words through dictionary-valid intermediate words
    - **crossword** — fill a numbered grid using across/down clues
    - **sudoku** — complete a uniquely solvable 9×9 digit grid
    - **codeword** — decode a numbered letter grid using starter letters
    - **word-square** — fill a symmetric word square from clues
    - **number-square** — satisfy the row/column equations of a 3×3 number grid
    - **canvas** — identify an admin-authored vector drawing with a text answer
- Interactive puzzle content is generally structured JSON in `question`;
  `word-ladder-v2` instead stores two comma-separated endpoint words.
- Generic text answers support pipe-separated alternatives and a `~` prefix for
  unordered matching. Type-specific encodings/checkers take precedence (see below).
- Codeword, Word Square, Number Square, and Word Ladder V2 accept valid solutions
  according to their rules, rather than requiring an exact match to the stored
  reference answer. Sudoku and crossword use the stored solution; Sudoku creation
  requires uniqueness, whereas crossword does not impose dictionary membership.
- Optional hints cost 10 points per reveal. Connections reveals category names;
  Clue Reveal shows its first clue free and charges for subsequent clues.
- Optional `explanation` is shown with the solution after solving or giving up.
- These types participate in the existing daily, archive, guest, saved-preview,
  hint, and result flows; no new per-type play endpoints are required.

#### Grid play feedback (web and mobile)

Crossword, Codeword and Sudoku distinguish the selected square with a stronger tint and outline. Crossword also tints the selected entry, Codeword tints other cells sharing its code, and Sudoku tints the selected row and column. Codeword lists unused A–Z letters, updating after assignments/erasures and counting starter letters as used.

Sudoku additionally checks the visible board for duplicate digits while typing, deleting,
pasting or restoring drafts. Every cell participating in a repeated digit in a row,
column or 3×3 box is flagged, including givens, with descriptions identifying the digit
and affected unit. Web exposes `aria-invalid` and associated descriptions; mobile exposes
conflict text on cells and the keyboard input, with changed-summary announcements. These
are visible rule conflicts, not an identification of the wrong cell: no solution digit
is read or revealed, and a non-conflicting wrong digit remains unflagged until submission.
Duplicates remain editable/saveable, and complete boards can still be submitted. Local
warnings make no attempt/hint request and add no scoring penalty. Correcting/deleting a
digit immediately recomputes all affected conflicts. No API or storage format change.

Failed daily/archive submissions, for guests and accounts, include `error_cells`: zero-based row-major indices. Crossword and Sudoku identify incorrect cells. Codeword identifies inconsistent code/letter assignments, changed givens, and every cell in rejected dictionary words; it never compares against the reference solution. These server-error highlights and accessible indications appear only after submitting and clear when the grid changes; Sudoku's live duplicate warnings are independent and recomputed from current entries. Normal wrong-guess penalties apply. Feedback contains no replacement letters, is not persisted in drafts, and is absent from puzzle-detail responses. Terminal and unrelated-type attempt responses return `[]`.

This is an additive response field; older clients can ignore it and newer clients tolerate omission from older backends. Release the backend first to enable feedback. No storage/schema migration is required.

### 2. Scoring System

Scoring uses elapsed time from **first opening the puzzle** (`opened_at`), not
elapsed time since its scheduled date.

```
daily_score = max(10, time_base - incorrect_guesses * 5 - hints_used * 10
                     - length_penalty)
archive_score = max(10, daily_score - 10)

Time base (elapsed whole minutes):
  0–10 minutes:   100
  11–15 minutes:   90
  16–30 minutes:   75
  31–60 minutes:   50
  61+ minutes:     30
```

- Incorrect guesses deduct 5 points each; each hint deducts 10 points.
- A valid Word Ladder V2 solution longer than the reference route receives a
  flat 10-point length penalty, not a penalty per extra word.
- Solved puzzles have a minimum score of 10. Giving up reveals the solution,
  records `gave_up`, and awards 0 instead of a solved score.
- Authenticated daily and archive scores are stored on attempts. Archive scores
  use the additional 10-point deduction and can contribute to league aggregates.
- Guest solves store the calculated score on their completion event. Guest results
  stay with the guest session and do not contribute to account or league scores.

Community statistics on play/results show the three metrics prominently. A collapsed
**About these stats** disclosure explains that they are a **snapshot at load**, which
may not include the player's latest solve; clients do not manufacture updated
percentages. Solve rate uses recorded participants (signed-in attempts excluding
benchmark accounts, plus guest sessions with completion/give-up events), not all
page visitors. Average score uses signed-in solves; average time also includes
recorded guest solve durations. Reload/refetch obtains the latest available snapshot.

### 3. User Authentication

- **OTAC flow only** (no passwords) — unchanged from v1
- Flow:
    1. User enters email address
    2. Email sent with a 6-character one-time code
    3. User enters code to gain access
- Sessions issued as **JWT tokens**
    - Web: stored in HttpOnly, Secure, SameSite=Strict cookie (transparent to user)
    - Mobile: stored in Expo SecureStore
- Token expiry: 30 days
- Rate limiting: 5 login attempts per minute per IP

### 4. Mini Leagues

Unchanged from v1.

- Users create leagues with a 6-character invite code
- Leaderboards: daily, weekly, all-time
- Users can be members of multiple leagues
- League creator can delete the league; ownership transfers on leave

### 5. Puzzle Archive

- Browsable by **all users** (authenticated and guest) — expanded from v1
- Archive puzzles use the same play/checking UI as daily puzzles and score with
  an additional 10-point deduction (minimum 10 when solved).
- Hints and give-up are available on archive puzzles.
- Authenticated users see completion state; the calendar distinguishes completed
  and given-up dates. A random-uncompleted endpoint supports finding another puzzle.
- Calendar availability exposes released puzzle IDs/dates, never future puzzles.

### Calendar and play screens

- The web header offers a **Light mode** switch. Dark is the default on a new browser, and the selected appearance is saved in that browser across pages and reloads.
- The calendar starts the week on Monday, distinguishes solved and given-up dates and offers a daily play, resume or result action.
- Archive rows show date, puzzle type and status, with filters for all puzzles, puzzles to play and solved puzzles. Leagues previews standings and highlights the signed-in player. Account groups profile editing, score summaries and settings.
- Word Ladder, Connections, Sudoku and Word Search include instructions beside the board. Players stage and edit Connections groups before checking, use the Sudoku keypad for digits or session-only notes, and add a Word Search guess by tapping its first and last letters in spelling order. The typed Word Search input remains available.

### Puzzle controls

- **Reset board** clears pairs and the active selection in Match Pairs and returns all phrases to the starting layout in Connections. Hints, the timer, and previous guess penalties carry through the reset.
- Multiple Choice previews the selected option and sends an attempt when the player checks it. The original Word Ladder puts answer fields between the given steps. Number Grid accepts input in the missing square. Math and Number Grid provide a decimal keyboard and a minus control.
- Countdown groups the target and expression above the tiles. The running total remains a paid hint. Scrabble combines separate Word and Score fields into its existing answer format and offers a placement preview without calculating the score. Word Wheel can mark the start and reading direction.
- Crossword keeps the active clue near the grid, with explicit Across and Down controls. Codeword allows choosing a code and assigning or erasing its letter through the key. Number Square highlights the active equations, and Word Square shows the active clues and mirrored cell.
- Chess shows the move preview on a full-width board and prompts for the promotion piece when needed. Image Tap lets players nudge the selected location using the original normalized frame. Image Order supports drag and labelled move buttons. Image Word has retry and enlargement controls, and Canvas drawings can be enlarged without dropping their descriptions.

### Secondary screens

- Web sign-in focuses the code field after the email step and returns focus to the email field when the player changes address. The guide offers jump links to scoring, saved progress, and puzzle types. Support and data deletion keep their email actions, and the Privacy Policy displays the published policy text.
- Web admin pages use a wider layout for tables and puzzle builders. Tables can scroll within their own region on narrow screens. Completion event filters have visible labels for each field.
- Native email and verification screens and standalone league forms use scrollable panels, with the submit action reachable while the keyboard is open.

### Result presentation (web)

Results show score (or give-up status) and elapsed time before the revealed answer and
explanation. Elapsed time is omitted when timestamps are unavailable/invalid; give-up
labels it as time spent. Guests see one login prompt within the puzzle/results flow
(the site navigation still offers login). The next-puzzle action is **Play another puzzle**.
Completed guest calendar dates reopen the saved daily or archive result for that
guest session. Earlier completions can show the solution with no recorded score.

### 6. Share

- Result pages include a one-tap share button that copies a pre-formatted
  message to clipboard
- Message format (daily): `"I solved the Daily Puzzle Pause at HH:MM, in N
guesses and N hints! Check out the puzzle here: {url}"`
- Message format (archive): `"I solved Daily Puzzle Pause #N at HH:MM, in N
guesses and N hints! Check out the puzzle here: {url}"`

### 7. Admin

- Admin interface for managing puzzles (web only)
- Create, edit, delete, and preview puzzles
- Admin identified by email address (configured via environment variable)
- Saved preview renders the puzzle as it will appear to users at
  `/admin/puzzles/:id/preview`; creation/editing uses `/admin/puzzles/:id`
  (`new` for creation).
- Type-specific builders generate serialized `question` and `answer` fields.
  The API validates the effective puzzle on both create and update, returning
  HTTP 400 for puzzle-validation errors. Date collisions on create return 409.
- A saved preview is distinct from the live authoring previews described below.

#### Codeword authoring

- Edit the solved grid as one text row per line (`A–Z` answers, `#` black cells),
  alongside a live numbered preview. Lowercase letters are interpreted as uppercase.
- Switch between **Solution** (all answer letters) and **Player view** (codes and
  chosen starters only); both update without saving.
- Require 3–25 rows and 3–25 equal-length columns and at least one answer letter.
  Inline errors identify uneven rows and unsupported characters. Empty rows and
  unsupported characters are preserved and flagged, never silently removed.
- Each distinct letter receives a code in first-appearance order. Store starter
  selections by letter while editing so they survive code renumbering.
- Starter controls show letter, code, frequency, and revealed state. Clicking a
  letter highlights all its occurrences; **Clear starters** removes selections.
  Report active starter count and revealed letter-cell count/percentage; black
  cells and letters removed from the grid do not inflate coverage.
- Automatically check all across/down runs of two or more letters after a short
  debounce (350 ms). Use the backend dictionary also used for save and play.
  List Across/Down entries with coordinates, mark rejected words with red cell
  borders, and let selecting an entry highlight its cells.
- Known dictionary failures and malformed grids block browser form submission;
  the server independently validates on save. While a check is pending or
  unavailable, save validation still occurs on the server. Offer retry on failure
  and ignore responses for obsolete grids.
- Any consistent one-to-one code/letter mapping that respects starters and forms
  dictionary words is accepted in play, not just the stored reference solution.
  There is no uniqueness or difficulty guarantee.

#### Crossword authoring

- Use the same preserved-input grid workflow and 3–25 dimension rules, with
  automatic crossword numbering. Require at least one across/down entry.
- Live **Solution** and **Player view** show numbered cells; player preview hides
  answer letters and displays the clues with entry lengths.
- Focusing a clue highlights its entry. Clicking a grid cell focuses the associated
  clue; repeat-clicking an intersection switches Across/Down. Show the selected
  number, direction, and length (also the answer in solution view).
- Across/Down clue groups show completion counts, answer text, length, and inputs.
  Provide **Show unfinished only**, **Next missing clue**, and missing-clue links
  that focus the relevant input. Keep an active field mounted while typing under
  the unfinished filter. Whitespace-only clues count as missing.
- Malformed grids and missing clues block saving; retain existing clues while a
  temporarily malformed grid is being edited.
- Treat clues as independent entries, not values keyed only by answer text:
  duplicate answers in the same direction may have different clues. Preserve
  unchanged entries and confidently matched moved words through renumbering.
  If an entry changes at the same start position/direction, retain the matched
  clue and flag **Answer changed—review clue**. A **Mark reviewed** control clears
  that advisory flag. Ambiguous unmatched entries require new clues rather than
  guessing which duplicate clue to reuse. Review state is editor-local, not stored
  in the puzzle JSON.
- Readiness reports grid size, entry count, completed/missing clues, and review
  count. Quality notes flag isolated cells, disconnected sections, repeated answers,
  and two-letter entries; clues containing their answer also get an editorial note.
- Dictionary checks share the codeword checking service but are **advisory only**:
  use amber borders and **Review answer** links, not invalid-word save errors.
  Names, abbreviations, and themed entries are allowed. Dictionary failures,
  quality notes, and retained-clue review flags do not block saving. Retry and
  stale-response handling match the codeword builder.

#### Other recent builders

- **Sudoku:** manually type a solution and choose givens, or generate a puzzle.
  Generation targets 44, 36, or 28 clues while preserving a unique solution;
  targets are not difficulty ratings and extra givens may be retained. Confirm
  replacement of non-empty work. Show given count, incomplete cells, and uniqueness
  feedback; the backend independently enforces a complete valid solution and
  exactly one solution on save.
- **Word Square:** select size 3–6, enter one word and clue per row, and show
  symmetry mismatch feedback. Generate up to five candidate squares with an optional
  starting word, or suggest completions preserving existing words/partial row
  prefixes. Preview candidates before applying; preserve clues only for unchanged
  words. Generation uses a cached, frequency-filtered word list, prefix-indexed
  backtracking, distinct rows, and bounded search (100,000 visits / two seconds
  after vocabulary loading). Report when the search is truncated; failure to find
  a candidate does not prove impossibility. Editors review vocabulary and write
  clues. The admin-only `POST /api/admin/word-square/generate` accepts `size`,
  optional `starting_word`, `rows`, and `limit` (1–10), returning `candidates`
  (row-word arrays) and `truncated`. Save validation still independently checks
  symmetry and dictionary words.
- **Number Square:** enter nine solution numbers, choose given cells and each
  row/column operator, and calculate the six totals automatically. Report division
  by zero/non-integer totals; use standard multiplication/division precedence.
- **Canvas:** draw rectangles, ellipses, lines/arrows, freehand paths, and text.
  Support selection, multi-selection/marquee, move/resize, styling, layering,
  duplicate/delete, copy/paste, undo/redo, and a configurable background. Use app
  palette swatches or custom colours. Store the vector scene, optional alternative
  description, prompt, and text answer rather than an uploaded raster drawing.

## Database Schema

The core schema extends V1 with explanations, attempt opening times, give-up
state, and daily/archive source tracking. The SQL below summarizes the core tables;
ORM models and database migrations remain authoritative for indexes and defaults.
Completion analytics additionally use `puzzle_completion_events`, linking a puzzle
to either a user or guest-session ID with completion time, source, give-up state,
wrong-guess count, and elapsed completion time. The nullable `guest_score` column
stores scores for new guest solves. These events are separate from scored
authenticated attempts.

```sql
CREATE TABLE users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    email       TEXT UNIQUE NOT NULL,
    display_name TEXT,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE auth_tokens (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER REFERENCES users(id),
    email       TEXT NOT NULL,
    token       TEXT UNIQUE NOT NULL,
    short_code  TEXT,
    expires_at  DATETIME NOT NULL,
    used        INTEGER DEFAULT 0,
    attempts    INTEGER DEFAULT 0
);

-- Sessions stored server-side; token included in JWT sub claim
CREATE TABLE sessions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER REFERENCES users(id) NOT NULL,
    token       TEXT UNIQUE NOT NULL,
    expires_at  DATETIME NOT NULL
);

CREATE TABLE puzzles (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    puzzle_date  DATE UNIQUE NOT NULL,
    puzzle_type  TEXT NOT NULL,
    puzzle_name  TEXT NOT NULL DEFAULT '',
    -- For simple types: plain text question
    -- For interactive types: JSON structure (see Puzzle Type Schemas below)
    question     TEXT NOT NULL,
    answer       TEXT NOT NULL,   -- pipe-separated alternatives; ~ prefix = unordered
    hint         TEXT,
    explanation  TEXT,
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE attempts (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id           INTEGER REFERENCES users(id) NOT NULL,
    puzzle_id         INTEGER REFERENCES puzzles(id) NOT NULL,
    opened_at         DATETIME,
    completed_at      DATETIME,
    incorrect_guesses INTEGER DEFAULT 0,
    hint_used         INTEGER DEFAULT 0,
    score             INTEGER,
    solved            INTEGER DEFAULT 0,
    gave_up           INTEGER NOT NULL DEFAULT 0,
    source            TEXT NOT NULL DEFAULT 'daily', -- daily or archive
    UNIQUE(user_id, puzzle_id)
);

CREATE TABLE leagues (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    invite_code TEXT UNIQUE NOT NULL,
    creator_id  INTEGER REFERENCES users(id) NOT NULL,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE league_members (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    league_id   INTEGER REFERENCES leagues(id) NOT NULL,
    user_id     INTEGER REFERENCES users(id) NOT NULL,
    joined_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(league_id, user_id)
);
```

## Puzzle Type Schemas

Simple types (`word`, `math`, `choice`, `ladder`, `wordsearch`) store their
content as plain text in `question`, consistent with v1. Choice uses
`prompt|option A|option B|...` with a single answer letter; Wordsearch includes a
`Find:` section: either a legacy named target (`Find: EARTH`) or a count
(`Find: 8`), optionally followed by `Theme: Animals`. Word Ladder V2 is also text-based
(see below). Other interactive types store structured JSON in `question`.

The API's `question` value is a **string containing JSON**, not a nested JSON
object. The examples below show that string's decoded content. Answer formats
are type-specific; `|` is a group delimiter for Connections, not alternative answers.

### wordsearch

The question contains letter-grid rows (normally space-separated), a `Find:` line
and an optional `Theme:` line. `Find: N` requests N answer fields; a legacy named
`Find: WORD` requests one. Answers are space-separated words, with a leading `~`
for unordered multi-word answers. Submission encoding and server checking are unchanged.

Web and mobile use a compact two-column answer list, numbered/accessibly labelled
fields, and an **X of N entered** counter beside Submit. This counts non-empty entries,
not validated words. All fields must be entered before submitting. Wrong or failed
submissions retain entries for correction/retry; this is not navigation/reload autosave.
Web places board and answers side by side when the viewport is wide enough, stacked
on small screens; wide grids scroll instead of widening the page.

After solving or giving up, both clients show the grid with answer locations highlighted.
Selecting a word isolates its path; selecting it again restores all highlights. Visible
start/end row and column coordinates provide a non-colour location description. Words
may run horizontally, vertically, diagonally or backwards. The format contains no
coordinates, so clients deterministically show the first valid occurrence, not a guaranteed
authored placement. Malformed grids/missing words retain a readable answer list with
**Location unavailable**. Answer words/paths are derived only from revealed result data,
not used to judge live guesses. No backend, database or mobile wire-contract changes.

### order

```json
{
    "prompt": "Arrange these events in chronological order",
    "items": ["Moon landing", "World War II", "French Revolution", "Roman Empire"]
}
```

Answer: comma-separated correct order by index e.g. `"3,2,1,0"`

### match

```json
{
    "prompt": "Match each country to its capital",
    "left": ["France", "Japan", "Brazil"],
    "right": ["Tokyo", "Paris", "Brasília"]
}
```

Answer: comma-separated right-side indices for each left item e.g. `"1,0,2"`

The web player includes expandable instructions beside the board, announced selection,
direct keyboard focus from a selected left item to the answers, and a matched counter
beside Submit Matches. Every item needs a unique partner before submission. Matches and
timer/penalty metadata save locally across daily/archive navigation and reloads, scoped
to the guest or account and puzzle ID. Match drafts are device-only, not account-synced;
mobile match persistence is unchanged. See [saved progress](saved-progress.md).

### connections

```json
{
    "prompt": "Group these into two categories",
    "items": ["Salmon", "Trout", "Cod", "Oak", "Pine", "Elm"],
    "categories": ["Fish", "Trees"]
}
```

Answer: pipe-separated comma-delimited index groups, one per category, e.g.
`"0,1,2|3,4,5"` (not JSON). Groups and indices within groups are
order-independent when checking a guess. Items divide evenly among categories.
Web and mobile display the items in four columns, independent of category count.

### image-tap

```json
{
    "prompt": "Where is the Eiffel Tower?",
    "image_url": "/assets/puzzles/123/map.jpg"
}
```

Answer: normalized `"x,y"` coordinates in [0, 1], e.g. `"0.52,0.38"`.
The answer checker parses coordinates numerically and accepts a Euclidean distance
of at most 0.03 in normalized coordinates, so nearby taps and different decimal
formats work. A legacy `target` property, if present, is stripped from unsolved
public responses; its radius is not used.

### image-order

```json
{
    "prompt": "Arrange these panels in story order",
    "images": [
        "/assets/puzzles/123/tile_0.jpg",
        "/assets/puzzles/123/tile_1.jpg",
        "/assets/puzzles/123/tile_2.jpg"
    ]
}
```

Answer: comma-separated correct order by index e.g. `"2,0,1"`

### Other established interactive formats

| Type          | Decoded `question` fields                                           | Stored `answer`                                               |
| ------------- | ------------------------------------------------------------------- | ------------------------------------------------------------- |
| `image-word`  | `prompt`, `image_url`                                               | Non-empty text; generic alternatives allowed                  |
| `numgrid`     | `prompt`, `grid` array containing exactly one `null`                | Missing number as text                                        |
| `countdown`   | `prompt`, numeric `target`, `numbers`, `operators`                  | Target as numeric text; players submit JSON expression tokens |
| `scrabble`    | `prompt`, `board`, `modifiers`, `rack` arrays                       | `word score`, e.g. `romance 34`                               |
| `word-wheel`  | `prompt`, `wheels`, each with a `letters` array (`null` for blanks) | Space-separated words, one per wheel                          |
| `clue-reveal` | `prompt`, at least two non-empty `clues`                            | Non-empty text; generic alternatives allowed                  |
| `chess`       | `fen` (optional `prompt`)                                           | Mating move in SAN or UCI; checked with chess rules           |

Countdown submissions encode the selected tiles as a JSON string, for example
`["50","×","6","+","3","×","2"]`. The server checks allowed operators,
uses each supplied number at most once, and evaluates the expression with exact
fractions rather than executing submitted code. A bare target is not a solution.
The ten-point Countdown hint purchase also unlocks the running total; the hint
and Show total controls buy the same aid, never two separate charges.

Clue Reveal's first clue is public immediately; subsequent clues are returned
through the hint flow. Connections category names are also withheld until
revealed. Do not put secret answers into public prompt, image, or canvas content.

### word-ladder-v2

`question`: `"cold, warm"` (start and end words). Stored `answer`:
`"cord, word, ward"` (intermediate words only).

- Admin create/update computes the reference route from the endpoints, replacing
  the submitted answer. The search prefers routes through more common words,
  falling back to rarer words if needed; it is shortest within the selected
  vocabulary, not an unconditional shortest path across all dictionary words.
- Every step changes exactly one letter; words have equal length and must be in
  the shared dictionary. At least one intermediate word is required by validation.
- Any valid player route is accepted. A redundantly entered final endpoint is
  tolerated. A route longer than the computed reference incurs the flat 10-point
  penalty described under Scoring.
- Web validates the complete visible chain, including the last intermediate word
  to the fixed destination. Incomplete or non-single-letter links disable Submit
  and are guarded in the submit handler; completed invalid links have inline,
  accessible explanations. These checks do not call the API or add penalties.
  Dictionary membership remains server-authoritative, so a structurally valid
  route can still receive a wrong-guess penalty for a non-word.
- **Add word** and Enter insert a row and focus it; removing a row focuses a
  neighbour and revalidates the chain. Start, editable and destination letters
  share a column independent of add/remove controls; narrow screens place
  controls below the letters. A redundant destination remains accepted only
  after at least one intermediate word.
- Results keep the score above **Example shortest route** and **Your answer**.
  The submitted route is session state, not a new persisted answer/API field;
  a fresh load may only have the server's reference route available.

### crossword

```json
{
    "prompt": "Fill in the grid",
    "layout": ["...", ".#.", "..."],
    "clues": {
        "across": { "1": "Feline pet", "3": "Ribbon knot" },
        "down": { "1": "Yellow taxi", "2": "Pull a broken-down car" }
    }
}
```

Answer: `"CATA#OBOW"`, row-major including black cells.

- Layout uses `.` for answer cells and `#` for black squares, with 3–25 equal-width
  rows of 3–25 columns. Answer letters must be uppercase `A–Z` on save.
- Number starts in reading order; a cell receives one number if it begins an
  Across and/or Down run of at least two letters. Across/Down starts can share
  that number. Require at least one word.
- Clue objects must contain exactly the generated numbers for each direction,
  each with a non-empty, non-whitespace string. Duplicate answers can have separate
  clues because serialized clues are keyed by entry number, not answer text.
- Players select clues/cells, type shared crossing letters, navigate with arrow
  keys, and submit the completed grid. The stored answer is checked using the
  generic normalized text checker, not by solving clues or dictionary membership.

### sudoku

```json
{
    "prompt": "Fill every row, column and 3x3 box with 1-9.",
    "grid": "000010002005000600870000005340100026100000040000009008400000000087003090203400080"
}
```

Answer: `"634915872915872634872634915349158726158726349726349158491587263587263491263491587"`.

- `grid` is exactly 81 digits, with `0` for blanks and `1–9` for givens. The answer
  is exactly 81 digits `1–9` in row-major order, matching every given.
- Every solution row, column, and 3×3 box contains digits 1–9 exactly once; the
  starting grid must have **exactly one solution**. Validate these on create/update.
- Players cannot change given cells. Support digit entry/deletion, arrow-key
  navigation, active-cell highlighting, and numeric mobile keyboard input. Submit
  the full grid only when complete; result rendering displays the solved grid.

### codeword

```json
{
    "prompt": "Each number is a letter. Crack the code.",
    "cells": [
        [1, 2, 3],
        [2, 0, 4],
        [5, 4, 6]
    ],
    "givens": { "2": "A", "4": "O" }
}
```

Reference answer: `"CATA#OBOW"`, row-major with `#` for black squares.

- Require 3–25 equal-width rows of 3–25 columns; each cell is integer 0 (black) or
  1–26 (letter code). `givens` maps code strings to revealed uppercase letters.
- Save validation enforces matching black cells, uppercase answer letters, one
  letter per code, distinct letters for distinct codes, and starter consistency.
  Every Across/Down run of two or more letters must pass the shared dictionary.
- A player entry updates every cell with the same code. Given codes are read-only;
  a letter can belong to only one code. Support grid/key entry and arrow navigation.
- Accept any fill satisfying the same mapping, starter, and dictionary rules. The
  reference fill is not a uniqueness constraint and is what result rendering shows.

### word-square

```json
{
    "prompt": "Each row reads the same as the column with its number.",
    "size": 4,
    "clues": ["Not this", "Not there", "A region", "Group playing together"]
}
```

Reference answer: `"THATHEREAREATEAM"` (THAT / HERE / AREA / TEAM).

- `size` is integer 3–6 with exactly `size` non-empty clues. Answer is `size²`
  uppercase letters with no black cells; cell `(r,c)` must equal `(c,r)` and every
  row must be a dictionary word.
- The player fills the square; **any** symmetric dictionary-valid square of the
  required size is accepted. Clue semantics and equality to the stored reference
  are not evaluated server-side.

### number-square

```json
{
    "prompt": "Fill the blanks so every row and column equals its total.",
    "cells": [2, null, 4, null, 1, null, 3, null, 2],
    "row_ops": [
        ["+", "*"],
        ["-", "+"],
        ["*", "-"]
    ],
    "col_ops": [
        ["+", "*"],
        ["*", "+"],
        ["-", "/"]
    ],
    "row_results": [14, 10, 4],
    "col_results": [17, 5, 1]
}
```

Reference answer: `"2,3,4,5,1,6,3,2,2"`, nine comma-separated row-major numbers.

- Always 3×3; `cells` has nine entries, `null` for blanks or given integers 0–99.
- `row_ops`/`col_ops` each contain three operator pairs (`+`, `-`, `*`, `/`). Each
  results array has three integers. Display multiplication/division as ×/÷.
- Evaluate multiplication/division before addition/subtraction, using exact
  fractions on the server. Reject division by zero and equations whose result
  does not match the integer target. Numbers may repeat; there is no 1–9 uniqueness
  rule as in Sudoku.
- Accept any nine numbers 0–99 that retain all givens and satisfy all six equations;
  the saved reference need not be the only solution.

### canvas

```json
{
    "prompt": "What is this drawing?",
    "background": "#15191e",
    "alt": "A drawing of a building",
    "shapes": [
        { "type": "rect", "x": 250, "y": 280, "w": 300, "h": 200, "fill": "#ff9f43" },
        {
            "type": "path",
            "points": [
                [230, 290],
                [400, 140],
                [570, 290]
            ],
            "stroke": "#ff6b6b",
            "strokeWidth": 10
        }
    ]
}
```

Answer: text, e.g. `"house|a house|home"`, using the generic answer checker.

- Render a responsive inline SVG scene in an **800×600** coordinate system, not
  arbitrary HTML or imported executable SVG markup. Optional `alt` supplies an
  accessible description; it is public puzzle content.
- Shape types and required fields: `rect` (`x,y,w,h`), `ellipse` (`cx,cy,rx,ry`),
  `line` (`x1,y1,x2,y2`, optional `arrow`), `path` (`points` coordinate pairs), and
  `text` (`x,y,size,text`). Optional shared styles are `fill`, `stroke`, `strokeWidth`.
- Save validation limits scenes to 1–200 shapes and question strings to 50,000
  characters. Numeric coordinates/sizes must be between -1000 and 3000; stroke
  widths 0–50. Paths contain 2–2000 points; text contains 1–100 characters.
  Colours accept `#rgb`, `#rrggbb`, or `none` (including the optional background).
- Players view the drawing and submit a text answer; solution/results use the
  existing text-answer flow.

## API Endpoints

All endpoints return JSON. Authentication uses a session token passed as either
a cookie (`session=<token>`) or `Authorization: Bearer <token>` header.

### Authentication

| Method | Path               | Description                             |
| ------ | ------------------ | --------------------------------------- |
| `POST` | `/api/auth/login`  | Submit email; sends OTAC                |
| `POST` | `/api/auth/verify` | Submit OTAC code; returns session token |
| `POST` | `/api/auth/logout` | Invalidate session                      |
| `GET`  | `/api/auth/me`     | Current user info                       |

### Puzzle

| Method | Path                                                   | Description                                          |
| ------ | ------------------------------------------------------ | ---------------------------------------------------- |
| `GET`  | `/api/puzzle/today`                                    | Today's puzzle; answer omitted until solved/given up |
| `GET`  | `/api/puzzle/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD` | Released puzzle IDs/dates in the range               |
| `POST` | `/api/puzzle/attempt`                                  | Submit an answer                                     |
| `POST` | `/api/puzzle/hint`                                     | Reveal next hint (deducts points)                    |
| `POST` | `/api/puzzle/give-up`                                  | Record give-up and reveal solution for 0 points      |
| `GET`  | `/api/puzzle/result`                                   | Result for today's puzzle                            |

### Archive

| Method | Path                              | Description                                                 |
| ------ | --------------------------------- | ----------------------------------------------------------- |
| `GET`  | `/api/archive`                    | List of past puzzles                                        |
| `GET`  | `/api/archive/random-uncompleted` | Select another uncompleted archive puzzle                   |
| `GET`  | `/api/archive/:id`                | Single archive puzzle; answer omitted until solved/given up |
| `POST` | `/api/archive/:id/attempt`        | Submit an archive answer                                    |
| `POST` | `/api/archive/:id/hint`           | Reveal hint on archive puzzle                               |
| `POST` | `/api/archive/:id/give-up`        | Give up and reveal the solution                             |
| `GET`  | `/api/archive/:id/result`         | Result for an archive puzzle                                |

### Leagues

| Method   | Path                     | Description                  |
| -------- | ------------------------ | ---------------------------- |
| `GET`    | `/api/leagues`           | User's leagues               |
| `POST`   | `/api/leagues`           | Create league                |
| `GET`    | `/api/leagues/:id`       | League detail + leaderboard  |
| `POST`   | `/api/leagues/join`      | Join by invite code          |
| `DELETE` | `/api/leagues/:id`       | Delete league (creator only) |
| `POST`   | `/api/leagues/:id/leave` | Leave league                 |

### Account

| Method   | Path                           | Description                                 |
| -------- | ------------------------------ | ------------------------------------------- |
| `GET`    | `/api/account`                 | Account info                                |
| `PATCH`  | `/api/account`                 | Update display name                         |
| `DELETE` | `/api/account`                 | Delete the authenticated account            |
| `GET`    | `/api/account/completed-dates` | Completed/given-up dates for calendar state |

### Admin

| Method   | Path                              | Description                                                 |
| -------- | --------------------------------- | ----------------------------------------------------------- |
| `GET`    | `/api/admin/puzzles`              | List all puzzles                                            |
| `POST`   | `/api/admin/puzzles`              | Create puzzle                                               |
| `GET`    | `/api/admin/puzzles/:id`          | Get puzzle (including answer)                               |
| `PUT`    | `/api/admin/puzzles/:id`          | Update puzzle                                               |
| `DELETE` | `/api/admin/puzzles/:id`          | Delete puzzle                                               |
| `POST`   | `/api/admin/codeword/check-words` | Shared dictionary check for codeword and crossword builders |
| `GET`    | `/api/admin/stats`                | Puzzle, player, attempt, and completion counts              |
| `GET`    | `/api/admin/users`                | List users                                                  |
| `GET`    | `/api/admin/attempts`             | List attempts                                               |
| `GET`    | `/api/admin/attempts/:id`         | Attempt detail                                              |
| `PUT`    | `/api/admin/attempts/:id`         | Edit attempt fields                                         |
| `GET`    | `/api/admin/completion-events`    | Completion-event history                                    |

#### Shared authoring dictionary check

`POST /api/admin/codeword/check-words` requires an authenticated admin, even when
used by the crossword builder. Request:

```json
{ "words": ["CAT", "cab", "QZXQZX"] }
```

Response:

```json
{ "invalid_words": ["QZXQZX"] }
```

- At most 1250 words, each 2–25 ASCII letters; invalid request shapes return 422.
- Return sorted, distinct uppercase rejected words. Input checking is case-insensitive.
- Dictionary membership uses the shared `is_dictionary_word` helper:
  ASCII alphabetic words with `wordfreq.zipf_frequency(word, "en") > 0`.
- This is a word-membership service, not a full puzzle validator, clue validator,
  uniqueness solver, or difficulty estimator. Crossword uses it only for editorial
  guidance; codeword save/play also enforce dictionary membership.

### System

| Method | Path          | Description  |
| ------ | ------------- | ------------ |
| `GET`  | `/api/health` | Health check |

## Security

- All tokens generated with cryptographically secure random bytes
- OTAC short codes: 6 alphanumeric characters, single-use, 15-minute expiry
- Session tokens: 32 bytes, stored HttpOnly/Secure/SameSite=Strict on web
- Parameterised queries throughout (SQLAlchemy ORM)
- Input validated via Pydantic models at API boundary
- Rate limiting on auth endpoints (slowapi)
- Public play responses omit stored answers until solving or giving up. Admin
  responses intentionally include answers. Unsolved responses strip legacy
  image-tap `target`, Connections categories, and unrevealed Clue Reveal clues.
- Authoring preview/check endpoints are admin-only; browser validation is a UX
  aid and does not replace server-side validation on create/update.
- Admin endpoints protected by email allowlist (`ADMIN_EMAILS` env var)
- CORS configured to allow only the web and mobile origins

## Deployment

Same infrastructure as v1.

- **fly.io** single instance (SQLite-friendly)
- Persistent volume for SQLite database
- Two processes: FastAPI (uvicorn) + Next.js (node)
    - Or separate fly.io apps sharing the same volume if preferred
- Environment variables:
    - `RESEND_API_KEY` — email sending
    - `ADMIN_EMAILS` — comma-separated admin email addresses
    - `BASE_URL` — https://puzzlepause.app
    - `JWT_SECRET` — secret for signing session JWTs
    - `DATABASE_URL` — SQLite path or Postgres connection string

### SQLite → Postgres Migration Path

Start with SQLite (same operational model as v1). Migrate to Postgres when/if:

- Multi-region deployment is needed
- Write throughput becomes a constraint
- A managed database is preferred

SQLAlchemy abstracts the difference; migration requires only a `DATABASE_URL`
change and a schema migration via Alembic.

## Validation and Regression Coverage

- Backend tests cover create/update validation, shared dictionary endpoint input
  bounds/admin access, and rule-based answer checking (including valid alternative
  codeword/word-square/number-square fills).
- Builder unit tests cover solution/player views, grid errors, starter coverage,
  clue-to-grid focus, missing-clue navigation/filtering, independent duplicate clues,
  clue preservation/review on grid edits, and stale/failed dictionary requests.
- Sudoku tests cover generation and unique-solution validation. Canvas tests cover
  authoring interactions and scene validation/rendering.
- End-to-end coverage exercises daily/archive play and admin save/reload flows;
  see the [coverage matrix](e2e-coverage.md) for the maintained inventory.
- Test coverage is not a claim that every authoring interaction has a browser E2E
  test; component tests cover many of the new editor details.

## Mobile (Future)

The FastAPI backend is mobile-ready from day one — it accepts
`Authorization: Bearer` tokens alongside cookies, so Expo can consume the same
API without changes.

When mobile development begins:

- Expo (React Native) for iOS and Android
- Shared business logic in a `packages/core` monorepo package
  (puzzle validation helpers, scoring, API client)
- UI components are platform-specific (`apps/web` vs `apps/mobile`)
- Expo SecureStore for token storage
- Expo Router for navigation (mirrors Next.js App Router conventions)

## Migration from V1

1. Export the SQLite database from the v1 fly.io volume — schema is compatible
2. Stand up the FastAPI backend and verify all API endpoints against the
   existing data
3. Build and deploy the Next.js frontend, pointing at the new API
4. Cut DNS over; decommission the C server

No user-facing data is lost. Sessions will be invalidated (users log in once
after the migration).
