'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';

interface Props {
    question: string;
    answer: string;
    onChange: (question: string, answer: string) => void;
}

type GridWord = {
    text: string;
    direction: 'Across' | 'Down';
    row: number;
    col: number;
    cells: number[];
};

function parseInitial(question: string, answer: string) {
    try {
        const data = JSON.parse(question);
        const cols = data.cells[0].length;
        if (!cols) throw new Error('Empty grid');
        return {
            prompt: data.prompt ?? '',
            grid: (answer.match(new RegExp(`.{1,${cols}}`, 'g')) ?? []).join('\n'),
            givens: new Set<string>(Object.values(data.givens ?? {})),
        };
    } catch {
        return {
            prompt: 'Each number is a letter. Crack the code.',
            grid: 'CAT\nA#O\nBOW',
            givens: new Set<string>(),
        };
    }
}

// Match the backend: every across/down run of two or more letters is checked.
function gridWords(rows: string[]): GridWord[] {
    const words: GridWord[] = [];
    const cols = rows[0]?.length ?? 0;
    for (const direction of ['Across', 'Down'] as const) {
        const lines =
            direction === 'Across'
                ? rows
                : Array.from({ length: cols }, (_, c) => rows.map((r) => r[c]).join(''));
        lines.forEach((line, index) => {
            for (const match of line.matchAll(/[A-Z]{2,}/g)) {
                const start = match.index!;
                const row = direction === 'Across' ? index : start;
                const col = direction === 'Across' ? start : index;
                words.push({
                    text: match[0],
                    direction,
                    row,
                    col,
                    cells: Array.from({ length: match[0].length }, (_, i) =>
                        direction === 'Across' ? row * cols + col + i : (row + i) * cols + col
                    ),
                });
            }
        });
    }
    return words;
}

export default function CodewordBuilder({ question, answer, onChange }: Props) {
    const [initial] = useState(() => parseInitial(question, answer));
    const [prompt, setPrompt] = useState(initial.prompt);
    const [grid, setGrid] = useState(initial.grid);
    // Store by letter so starter selections survive code renumbering.
    const [givens, setGivens] = useState(initial.givens);
    const [view, setView] = useState<'solution' | 'player'>('solution');
    const [highlight, setHighlight] = useState<string | null>(null);
    const [selectedWord, setSelectedWord] = useState<string | null>(null);
    const [retry, setRetry] = useState(0);
    const [check, setCheck] = useState<{ key: string; invalid: string[]; error?: string } | null>(
        null
    );
    const inputRef = useRef<HTMLTextAreaElement>(null);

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
    const letters = rows.join('');
    const order = [...new Set(letters.replace(/[^A-Z]/g, ''))];
    if (!order.length) errors.push('Add at least one answer letter.');
    const codeOf = (letter: string) => order.indexOf(letter) + 1;
    const activeGivens = order.filter((letter) => givens.has(letter));
    const letterCount = [...letters].filter((ch) => /[A-Z]/.test(ch)).length;
    const revealedCount = [...letters].filter((ch) => activeGivens.includes(ch)).length;
    const valid = errors.length === 0;
    const words = valid ? gridWords(rows) : [];
    const wordKey = JSON.stringify([...new Set(words.map((word) => word.text))].sort());
    const currentCheck = valid && check?.key === wordKey ? check : null;
    const invalid = currentCheck?.invalid ?? [];
    const invalidCells = new Set(
        words.filter((word) => invalid.includes(word.text)).flatMap((word) => word.cells)
    );
    const selectedCells = new Set(
        words
            .filter((word) => `${word.direction}-${word.row}-${word.col}` === selectedWord)
            .flatMap((word) => word.cells)
    );

    useEffect(() => {
        // Never silently strip characters or collapse empty rows into a different puzzle.
        if (!valid) return;
        onChange(
            JSON.stringify({
                prompt,
                cells: rows.map((row) => [...row].map((ch) => (ch === '#' ? 0 : codeOf(ch)))),
                givens: Object.fromEntries(
                    activeGivens.map((letter) => [String(codeOf(letter)), letter])
                ),
            }),
            letters
        );
        // All derived values depend on grid/givens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [prompt, grid, givens, onChange, valid]);

    useEffect(() => {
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
                            error: 'Dictionary check unavailable. Try again; saving still validates on the server.',
                        });
                });
        }, 350);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [wordKey, valid, retry]);

    useEffect(() => {
        inputRef.current?.setCustomValidity(
            errors[0] ?? (invalid.length ? `Invalid words: ${invalid.join(', ')}` : '')
        );
    });

    function toggle(letter: string) {
        setHighlight(letter);
        setSelectedWord(null);
        setGivens((current) => {
            const next = new Set(current);
            if (!next.delete(letter)) next.add(letter);
            return next;
        });
    }

    return (
        <div
            data-testid="codeword-builder"
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
            <label>
                Prompt
                <input
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    data-testid="codeword-prompt"
                    style={{ width: '100%' }}
                />
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
                <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <label>
                        Solution grid (one row per line; # = black square)
                        <textarea
                            ref={inputRef}
                            value={grid}
                            onChange={(e) => {
                                setGrid(e.target.value);
                                setSelectedWord(null);
                            }}
                            rows={Math.min(Math.max(rows.length, 3) + 1, 26)}
                            data-testid="codeword-grid-input"
                            aria-invalid={!valid || invalid.length > 0}
                            aria-describedby="codeword-validation"
                            spellCheck={false}
                            style={{
                                width: '100%',
                                fontFamily: 'monospace',
                                textTransform: 'uppercase',
                            }}
                        />
                    </label>
                    <div id="codeword-validation" aria-live="polite">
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
                    aria-label="Live puzzle preview"
                    style={{ flex: '1 1 260px', minWidth: 0, overflowX: 'auto' }}
                >
                    <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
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
                        <div
                            data-testid="codeword-preview"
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
                                const revealed = givens.has(ch);
                                const marked = ch === highlight || selectedCells.has(i);
                                return (
                                    <div
                                        key={i}
                                        data-testid={`codeword-preview-cell-${i}`}
                                        aria-label={`Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}: ${black ? 'black square' : `code ${codeOf(ch)}${view === 'solution' || revealed ? `, ${ch}` : ''}${invalidCells.has(i) ? ', invalid word' : ''}`}`}
                                        style={{
                                            position: 'relative',
                                            width: 36,
                                            height: 36,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            background: black
                                                ? '#222'
                                                : marked
                                                  ? 'rgba(78,204,163,0.25)'
                                                  : 'var(--bg-card, rgba(128,128,128,0.08))',
                                            border: invalidCells.has(i)
                                                ? '2px solid #dc4545'
                                                : '1px solid #888',
                                            boxSizing: 'border-box',
                                            outline: marked ? '2px solid #4ecca3' : undefined,
                                            outlineOffset: -2,
                                            fontWeight: revealed ? 'bold' : undefined,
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
                                                    {codeOf(ch)}
                                                </span>
                                                <span style={{ paddingTop: 7 }}>
                                                    {view === 'solution' || revealed ? ch : ''}
                                                </span>
                                            </>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <p className="muted">Fix the grid errors to see the preview.</p>
                    )}
                    <p className="muted" style={{ fontSize: '0.85em' }}>
                        Red borders mark invalid words. Selected starter letters are highlighted.
                    </p>
                </section>
            </div>
            <section aria-label="Starter letters">
                <div style={{ marginBottom: 8 }}>
                    Starter letters — click to reveal or hide every occurrence for players.
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {order.map((letter) => {
                        const count = [...letters].filter((ch) => ch === letter).length;
                        return (
                            <button
                                key={letter}
                                type="button"
                                onClick={() => toggle(letter)}
                                aria-pressed={givens.has(letter)}
                                data-testid={`codeword-given-${codeOf(letter)}`}
                                style={{
                                    background: givens.has(letter)
                                        ? 'rgba(78,204,163,0.2)'
                                        : 'transparent',
                                    fontWeight: givens.has(letter) ? 'bold' : undefined,
                                }}
                            >
                                {letter} · code {codeOf(letter)} · {count}{' '}
                                {count === 1 ? 'cell' : 'cells'}
                                {givens.has(letter) ? ' · Revealed' : ''}
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        disabled={!activeGivens.length}
                        onClick={() => {
                            setGivens(new Set());
                            setHighlight(null);
                        }}
                    >
                        Clear starters
                    </button>
                </div>
                <p data-testid="codeword-status">
                    {order.length} distinct letters · {activeGivens.length} starter letters ·{' '}
                    {revealedCount}/{letterCount} letter cells revealed (
                    {letterCount ? Math.round((revealedCount / letterCount) * 100) : 0}%)
                </p>
            </section>
            <section aria-label="Dictionary check" aria-live="polite">
                <strong>Word check</strong>
                {!valid ? (
                    <p>Fix the grid errors to check words.</p>
                ) : !currentCheck ? (
                    <p>Checking words…</p>
                ) : currentCheck.error ? (
                    <p className="error">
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
                ) : (
                    <>
                        <p>
                            {invalid.length
                                ? `${invalid.length} invalid ${invalid.length === 1 ? 'word' : 'words'} — select a word below to locate it.`
                                : `All ${words.length} across/down words passed the dictionary check.`}
                        </p>
                        {(['Across', 'Down'] as const).map((direction) => (
                            <div key={direction} style={{ marginBottom: 8 }}>
                                <strong>{direction}: </strong>
                                {words
                                    .filter((word) => word.direction === direction)
                                    .map((word) => {
                                        const id = `${word.direction}-${word.row}-${word.col}`;
                                        const bad = invalid.includes(word.text);
                                        return (
                                            <button
                                                key={id}
                                                type="button"
                                                aria-pressed={selectedWord === id}
                                                onClick={() => {
                                                    setSelectedWord(id);
                                                    setHighlight(null);
                                                }}
                                                style={{
                                                    margin: 3,
                                                    border: bad ? '2px solid #dc4545' : undefined,
                                                }}
                                            >
                                                {word.text} (r{word.row + 1}, c{word.col + 1})
                                                {bad ? ' — invalid' : ''}
                                            </button>
                                        );
                                    })}
                            </div>
                        ))}
                    </>
                )}
                <p className="muted" style={{ fontSize: '0.85em' }}>
                    Uses the same dictionary as saving. Any consistent fill of valid words is
                    accepted, not just this solution.
                </p>
            </section>
        </div>
    );
}
