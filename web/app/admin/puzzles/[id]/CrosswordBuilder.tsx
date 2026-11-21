'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import {
    buildCrossword,
    CrosswordData,
    CrosswordWord,
    Direction,
} from '@/components/puzzle-types/crossword';

interface Props {
    question: string;
    answer: string;
    onChange: (question: string, answer: string) => void;
}

type Entry = CrosswordWord & { id: string; text: string; clue: string; review: boolean };
const DEFAULT_GRID = 'CAT\nA#O\nBOW';
const directions = ['across', 'down'] as const;
const title = (direction: Direction) => (direction === 'across' ? 'Across' : 'Down');
const entryId = (word: CrosswordWord, cols: number) =>
    `${word.direction}:${Math.floor(word.cells[0] / cols)},${word.cells[0] % cols}`;

function analyse(grid: string) {
    const rows = grid.toUpperCase().split('\n');
    const cols = rows[0].length;
    const errors: string[] = [];
    if (rows.length < 3 || rows.length > 25) errors.push('Grid must have 3–25 rows.');
    if (cols < 3 || cols > 25) errors.push('Grid must have 3–25 columns.');
    rows.forEach((row, i) => {
        if (row.length !== cols)
            errors.push(`Row ${i + 1} has ${row.length} cells; expected ${cols}.`);
        if (/[^A-Z#]/.test(row))
            errors.push(`Row ${i + 1}: use only letters A–Z and # for black squares (no spaces).`);
    });
    const layout = rows.map((row) => row.replace(/[A-Z]/g, '.'));
    const letters = rows.join('');
    const built = errors.length ? { words: [], numbers: [] } : buildCrossword(layout);
    if (!errors.length && !built.words.length)
        errors.push('Grid must contain at least one across or down word.');
    const entries: Entry[] = built.words.map((word) => ({
        ...word,
        id: entryId(word, cols),
        text: word.cells.map((i) => letters[i]).join(''),
        clue: '',
        review: false,
    }));
    return { rows, cols, layout, letters, errors, entries, numbers: built.numbers };
}

// Match unchanged entries first, then uniquely moved answers, then edited entries at
// the same location. Never key clues by answer text: duplicates need separate clues.
function reconcile(previous: Entry[], next: Entry[]): Entry[] {
    const remaining = new Set(previous);
    const matches = new Map<Entry, Entry>();
    function match(predicate: (old: Entry, entry: Entry) => boolean, unique = false) {
        for (const entry of next) {
            if (matches.has(entry)) continue;
            const candidates = [...remaining].filter(
                (old) => old.direction === entry.direction && predicate(old, entry)
            );
            if (candidates.length !== 1) continue;
            if (
                unique &&
                next.filter(
                    (other) =>
                        !matches.has(other) &&
                        other.direction === entry.direction &&
                        other.text === entry.text
                ).length !== 1
            )
                continue;
            matches.set(entry, candidates[0]);
            remaining.delete(candidates[0]);
        }
    }
    match((old, entry) => old.id === entry.id && old.text === entry.text);
    match((old, entry) => old.text === entry.text, true);
    match((old, entry) => old.id === entry.id);
    return next.map((entry) => {
        const old = matches.get(entry);
        return old
            ? {
                  ...entry,
                  clue: old.clue,
                  review: old.review || (old.text !== entry.text && !!old.clue.trim()),
              }
            : entry;
    });
}

function parseInitial(question: string, answer: string) {
    try {
        const data = JSON.parse(question) as CrosswordData;
        const cols = data.layout[0].length;
        if (!cols) throw new Error('Empty grid');
        const grid = (answer.match(new RegExp(`.{1,${cols}}`, 'g')) ?? []).join('\n');
        return {
            prompt: data.prompt ?? '',
            grid,
            entries: analyse(grid).entries.map((entry) => ({
                ...entry,
                clue: data.clues?.[entry.direction]?.[entry.number] ?? '',
            })),
        };
    } catch {
        return {
            prompt: 'Mini crossword',
            grid: DEFAULT_GRID,
            entries: analyse(DEFAULT_GRID).entries,
        };
    }
}

function qualityWarnings(letters: string, cols: number, entries: Entry[]) {
    const white = [...letters].flatMap((ch, i) => (ch === '#' ? [] : [i]));
    const covered = new Set(entries.flatMap((entry) => entry.cells));
    const isolated = white.filter((i) => !covered.has(i));
    const remaining = new Set(white);
    let sections = 0;
    while (remaining.size) {
        sections++;
        const pending = [remaining.values().next().value!];
        remaining.delete(pending[0]);
        while (pending.length) {
            const cell = pending.pop()!;
            const neighbours = [cell - cols, cell + cols];
            if (cell % cols > 0) neighbours.push(cell - 1);
            if (cell % cols < cols - 1) neighbours.push(cell + 1);
            for (const neighbour of neighbours) {
                if (remaining.delete(neighbour)) pending.push(neighbour);
            }
        }
    }
    const warnings: string[] = [];
    if (isolated.length)
        warnings.push(
            `${isolated.length} isolated ${isolated.length === 1 ? 'cell belongs' : 'cells belong'} to no entry.`
        );
    if (sections > 1) warnings.push(`Grid has ${sections} disconnected sections.`);
    const short = entries.filter((entry) => entry.text.length < 3);
    if (short.length)
        warnings.push(
            `${short.length} two-letter ${short.length === 1 ? 'entry' : 'entries'} — supported, but worth reviewing.`
        );
    const duplicates = [
        ...new Set(
            entries
                .filter((entry, i) => entries.findIndex((other) => other.text === entry.text) !== i)
                .map((entry) => entry.text)
        ),
    ];
    if (duplicates.length)
        warnings.push(`Repeated answers: ${duplicates.join(', ')}. Each entry has its own clue.`);
    return warnings;
}

export default function CrosswordBuilder({ question, answer, onChange }: Props) {
    const [initial] = useState(() => parseInitial(question, answer));
    const [prompt, setPrompt] = useState(initial.prompt);
    const [editor, setEditor] = useState({ grid: initial.grid, entries: initial.entries });
    const [view, setView] = useState<'solution' | 'player'>('solution');
    const [selected, setSelected] = useState<string | null>(null);
    const [unfinishedOnly, setUnfinishedOnly] = useState(false);
    const [retry, setRetry] = useState(0);
    const [check, setCheck] = useState<{ key: string; invalid: string[]; error?: string } | null>(
        null
    );
    const gridRef = useRef<HTMLTextAreaElement>(null);
    const clueRefs = useRef(new Map<string, HTMLInputElement>());
    const { rows, cols, layout, letters, errors, numbers } = analyse(editor.grid);
    const valid = errors.length === 0;
    const entries = valid ? editor.entries : [];
    const missing = entries.filter((entry) => !entry.clue.trim());
    const reviews = entries.filter((entry) => entry.review);
    const active = entries.find((entry) => entry.id === selected);
    const warnings = valid ? qualityWarnings(letters, cols, entries) : [];
    const wordKey = JSON.stringify([...new Set(entries.map((entry) => entry.text))].sort());
    const currentCheck = valid && check?.key === wordKey ? check : null;
    const flagged = currentCheck?.invalid ?? [];
    const flaggedCells = new Set(
        entries.filter((entry) => flagged.includes(entry.text)).flatMap((entry) => entry.cells)
    );

    useEffect(() => {
        if (!valid) return;
        const numbered = (direction: Direction) =>
            Object.fromEntries(
                entries
                    .filter((entry) => entry.direction === direction)
                    .map((entry) => [entry.number, entry.clue])
            );
        onChange(
            JSON.stringify({
                prompt,
                layout,
                clues: { across: numbered('across'), down: numbered('down') },
            }),
            letters
        );
        // Derived layout/entries depend on editor.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [prompt, editor, valid, onChange]);

    useEffect(() => {
        // These checks are advisory: crossword answers may be names or abbreviations.
        if (!valid) return;
        let cancelled = false;
        const timer = setTimeout(() => {
            api.admin
                .checkCodewordWords(JSON.parse(wordKey))
                .then((result) => {
                    if (!cancelled) setCheck({ key: wordKey, invalid: result.invalid_words });
                })
                .catch(() => {
                    if (!cancelled)
                        setCheck({
                            key: wordKey,
                            invalid: [],
                            error: 'Word check unavailable. You can still save, or retry.',
                        });
                });
        }, 350);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [wordKey, valid, retry]);

    useEffect(() => {
        gridRef.current?.setCustomValidity(
            errors[0] ??
                (missing.length
                    ? `${missing[0].number} ${title(missing[0].direction)} is missing a clue.`
                    : '')
        );
    });

    function editGrid(grid: string) {
        const next = analyse(grid);
        setEditor((current) => ({
            grid,
            entries: next.errors.length
                ? current.entries
                : reconcile(current.entries, next.entries),
        }));
        setSelected(null);
    }
    function editClue(id: string, clue: string) {
        setEditor((current) => ({
            ...current,
            entries: current.entries.map((entry) => (entry.id === id ? { ...entry, clue } : entry)),
        }));
    }
    function focusEntry(entry: Entry) {
        setSelected(entry.id);
        setUnfinishedOnly(false);
        // Filtering may have unmounted this field. Focus after React restores it.
        requestAnimationFrame(() => clueRefs.current.get(entry.id)?.focus());
    }
    function nextMissing() {
        if (!missing.length) return;
        const index = entries.findIndex((entry) => entry.id === selected);
        focusEntry(entries.slice(index + 1).find((entry) => !entry.clue.trim()) ?? missing[0]);
    }
    function selectCell(cell: number) {
        const candidates = entries.filter((entry) => entry.cells.includes(cell));
        if (!candidates.length) return;
        const index = candidates.findIndex((entry) => entry.id === selected);
        focusEntry(candidates[(index + 1) % candidates.length]);
    }

    return (
        <div
            data-testid="crossword-builder"
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
            <label>
                Prompt
                <input
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    data-testid="crossword-prompt"
                    style={{ width: '100%' }}
                />
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
                <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <label>
                        Solution grid (one row per line; # = black square)
                        <textarea
                            ref={gridRef}
                            value={editor.grid}
                            onChange={(event) => editGrid(event.target.value)}
                            rows={Math.min(Math.max(rows.length, 3) + 1, 26)}
                            data-testid="crossword-grid-input"
                            aria-invalid={!valid}
                            aria-describedby="crossword-validation"
                            spellCheck={false}
                            style={{
                                width: '100%',
                                fontFamily: 'monospace',
                                textTransform: 'uppercase',
                            }}
                        />
                    </label>
                    <div id="crossword-validation" aria-live="polite">
                        {errors.length > 0 && (
                            <ul className="error">
                                {errors.map((error) => (
                                    <li key={error}>{error}</li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
                <section
                    aria-label="Live crossword preview"
                    style={{ flex: '1 1 260px', minWidth: 0, overflowX: 'auto' }}
                >
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button
                            type="button"
                            aria-pressed={view === 'solution'}
                            onClick={() => setView('solution')}
                        >
                            Solution
                        </button>
                        <button
                            type="button"
                            aria-pressed={view === 'player'}
                            onClick={() => setView('player')}
                        >
                            Player view
                        </button>
                    </div>
                    <p>{prompt}</p>
                    {valid ? (
                        <>
                            <div
                                data-testid="crossword-preview"
                                aria-label={`${view === 'solution' ? 'Solution' : 'Player'} grid`}
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: `repeat(${cols}, 36px)`,
                                    gap: 2,
                                    width: 'max-content',
                                }}
                            >
                                {[...letters].map((ch, i) => {
                                    const black = ch === '#';
                                    const marked = active?.cells.includes(i);
                                    return (
                                        <button
                                            key={i}
                                            type="button"
                                            disabled={black}
                                            data-testid={`crossword-preview-cell-${i}`}
                                            onClick={() => selectCell(i)}
                                            aria-pressed={black ? undefined : !!marked}
                                            aria-label={`Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}: ${black ? 'black square' : `${numbers[i] ? `number ${numbers[i]}, ` : ''}${view === 'solution' ? ch : 'blank'}${flaggedCells.has(i) ? ', review answer' : ''}`}`}
                                            style={{
                                                position: 'relative',
                                                width: 36,
                                                height: 36,
                                                minWidth: 0,
                                                padding: 0,
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                background: black
                                                    ? '#222'
                                                    : marked
                                                      ? 'rgba(78,204,163,0.25)'
                                                      : 'var(--bg-card, rgba(128,128,128,0.08))',
                                                color: 'inherit',
                                                border: flaggedCells.has(i)
                                                    ? '2px solid #b97813'
                                                    : '1px solid #888',
                                                outline: marked ? '2px solid #4ecca3' : undefined,
                                                outlineOffset: -2,
                                            }}
                                        >
                                            {!black && (
                                                <>
                                                    <span
                                                        style={{
                                                            position: 'absolute',
                                                            top: 1,
                                                            left: 3,
                                                            fontSize: 9,
                                                        }}
                                                    >
                                                        {numbers[i]}
                                                    </span>
                                                    <span style={{ paddingTop: 7 }}>
                                                        {view === 'solution' ? ch : ''}
                                                    </span>
                                                </>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                            <p data-testid="crossword-selected">
                                {active
                                    ? `${active.number} ${title(active.direction)}${view === 'solution' ? ` · ${active.text}` : ''} · ${active.text.length} letters`
                                    : 'Select a cell or clue. Click an intersection again to switch direction.'}
                            </p>
                            {view === 'player' && (
                                <div aria-label="Player clues">
                                    {directions.map((direction) => (
                                        <div key={direction}>
                                            <strong>{title(direction)}</strong>
                                            {entries
                                                .filter((entry) => entry.direction === direction)
                                                .map((entry) => (
                                                    <p key={entry.id}>
                                                        {entry.number}.{' '}
                                                        {entry.clue.trim() ||
                                                            '(Clue not written yet)'}{' '}
                                                        ({entry.text.length})
                                                    </p>
                                                ))}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    ) : (
                        <p className="muted">Fix the grid errors to see the preview.</p>
                    )}
                    <p className="muted" style={{ fontSize: '0.85em' }}>
                        Amber borders mark answers to review, not save errors.
                    </p>
                </section>
            </div>
            <section aria-label="Clue editor">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                    <label>
                        <input
                            type="checkbox"
                            checked={unfinishedOnly}
                            onChange={(event) => {
                                setUnfinishedOnly(event.target.checked);
                                setSelected(null);
                            }}
                        />{' '}
                        Show unfinished only
                    </label>
                    <button type="button" onClick={nextMissing} disabled={!missing.length}>
                        Next missing clue
                    </button>
                </div>
                {!valid ? (
                    <p>Fix the grid errors to edit clues. Your existing clues are retained.</p>
                ) : (
                    directions.map((direction) => {
                        const group = entries.filter((entry) => entry.direction === direction);
                        return (
                            <div key={direction} style={{ marginTop: 12 }}>
                                <strong>
                                    {title(direction)} —{' '}
                                    {group.filter((entry) => entry.clue.trim()).length} of{' '}
                                    {group.length} clues complete
                                </strong>
                                {group
                                    .filter(
                                        (entry) =>
                                            !unfinishedOnly ||
                                            !entry.clue.trim() ||
                                            entry.review ||
                                            entry.id === selected
                                    )
                                    .map((entry) => (
                                        <div
                                            key={entry.id}
                                            style={{
                                                padding: 8,
                                                marginTop: 6,
                                                border:
                                                    selected === entry.id
                                                        ? '2px solid #4ecca3'
                                                        : '1px solid #888',
                                                borderRadius: 4,
                                            }}
                                        >
                                            <label
                                                style={{
                                                    display: 'flex',
                                                    flexWrap: 'wrap',
                                                    gap: 8,
                                                    alignItems: 'center',
                                                }}
                                            >
                                                <span style={{ minWidth: 140 }}>
                                                    {entry.number}. {entry.text} (
                                                    {entry.text.length})
                                                </span>
                                                <input
                                                    ref={(element) => {
                                                        if (element)
                                                            clueRefs.current.set(entry.id, element);
                                                        else clueRefs.current.delete(entry.id);
                                                    }}
                                                    value={entry.clue}
                                                    onFocus={() => setSelected(entry.id)}
                                                    onChange={(event) =>
                                                        editClue(entry.id, event.target.value)
                                                    }
                                                    data-testid={`crossword-clue-${direction}-${entry.number}`}
                                                    aria-label={`${entry.number} ${title(direction)} clue for ${entry.text}`}
                                                    aria-invalid={!entry.clue.trim()}
                                                    required
                                                    style={{ flex: '1 1 180px', minWidth: 0 }}
                                                />
                                            </label>
                                            {!entry.clue.trim() && (
                                                <div className="error">Missing clue</div>
                                            )}
                                            {entry.review && (
                                                <div>
                                                    Answer changed—review clue.{' '}
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setEditor((current) => ({
                                                                ...current,
                                                                entries: current.entries.map(
                                                                    (item) =>
                                                                        item.id === entry.id
                                                                            ? {
                                                                                  ...item,
                                                                                  review: false,
                                                                              }
                                                                            : item
                                                                ),
                                                            }))
                                                        }
                                                    >
                                                        Mark {entry.number} {title(direction)}{' '}
                                                        reviewed
                                                    </button>
                                                </div>
                                            )}
                                            {flagged.includes(entry.text) && (
                                                <div>
                                                    Review answer — not found in the dictionary.
                                                </div>
                                            )}
                                            {entry.clue
                                                .trim()
                                                .toUpperCase()
                                                .includes(entry.text) && (
                                                <div className="muted">
                                                    The clue contains its answer — worth reviewing.
                                                </div>
                                            )}
                                        </div>
                                    ))}
                            </div>
                        );
                    })
                )}
            </section>
            <section
                aria-label="Puzzle readiness"
                aria-live="polite"
                data-testid="crossword-status"
            >
                <strong>
                    {!valid
                        ? 'Fix grid errors before saving'
                        : missing.length
                          ? `${missing.length} missing ${missing.length === 1 ? 'clue' : 'clues'}`
                          : 'Ready to save'}
                </strong>
                {valid && (
                    <>
                        <p>
                            {cols} × {rows.length} grid · {entries.length} entries ·{' '}
                            {entries.length - missing.length}/{entries.length} clues complete
                            {reviews.length ? ` · ${reviews.length} clues to review` : ''}
                        </p>
                        {missing.length > 0 && (
                            <div>
                                {missing.map((entry) => (
                                    <button
                                        key={entry.id}
                                        type="button"
                                        onClick={() => focusEntry(entry)}
                                        style={{ margin: 3 }}
                                    >
                                        {entry.number} {title(entry.direction)} is missing a clue
                                    </button>
                                ))}
                            </div>
                        )}
                        {warnings.length > 0 && (
                            <>
                                <strong>Quality notes (do not block saving)</strong>
                                <ul>
                                    {warnings.map((warning) => (
                                        <li key={warning}>{warning}</li>
                                    ))}
                                </ul>
                            </>
                        )}
                    </>
                )}
            </section>
            <section aria-label="Advisory word check" aria-live="polite">
                <strong>Answer check — advisory only</strong>
                {!valid ? (
                    <p>Fix the grid errors to check answers.</p>
                ) : !currentCheck ? (
                    <p>Checking answers…</p>
                ) : currentCheck.error ? (
                    <p>
                        {currentCheck.error}{' '}
                        <button
                            type="button"
                            onClick={() => {
                                setCheck(null);
                                setRetry((value) => value + 1);
                            }}
                        >
                            Retry
                        </button>
                    </p>
                ) : flagged.length ? (
                    <>
                        <p>{flagged.length} answers to review:</p>
                        {entries
                            .filter((entry) => flagged.includes(entry.text))
                            .map((entry) => (
                                <button
                                    key={entry.id}
                                    type="button"
                                    onClick={() => focusEntry(entry)}
                                    style={{ margin: 3 }}
                                >
                                    {entry.number} {title(entry.direction)} · {entry.text} — review
                                    answer
                                </button>
                            ))}
                    </>
                ) : (
                    <p>All {entries.length} answers found in the dictionary.</p>
                )}
                <p className="muted" style={{ fontSize: '0.85em' }}>
                    Names, abbreviations, themed answers and unusual words may be valid crossword
                    entries. These checks never block saving. Clue numbers update automatically as
                    you edit the grid.
                </p>
            </section>
        </div>
    );
}
