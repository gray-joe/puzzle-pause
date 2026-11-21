'use client';

import { useRef, useState } from 'react';
import { AttemptResult, Puzzle, ProgressEntries } from '@/lib/api';
import { parseQuestion } from './parseQuestion';
import { CellNumber, cellStyle, gridStyle, LetterGrid, lastChar } from './grid';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (guess: string) => Promise<AttemptResult | undefined>;
    loading: boolean;
    initialEntries?: ProgressEntries | null;
    onProgress?: (entries: ProgressEntries) => void;
}

export interface CodewordData {
    prompt: string;
    cells: number[][];
    givens: Record<string, string>;
}

export default function CodewordPuzzle({
    puzzle,
    solved,
    onSubmit,
    loading,
    initialEntries,
    onProgress,
}: Props) {
    const data = parseQuestion<CodewordData>(puzzle.question);
    const cells = data?.cells ?? [];
    const cols = cells[0]?.length ?? 0;
    const flat = cells.flat();
    const givens = data?.givens ?? {};
    const [letters, setLetters] = useState<Record<number, string>>(() =>
        initialEntries && !Array.isArray(initialEntries)
            ? initialEntries
            : Object.fromEntries(Object.entries(givens).map(([code, ch]) => [Number(code), ch]))
    );
    const [active, setActive] = useState(-1);
    const [feedback, setFeedback] = useState<{ guess: string; cells: number[] } | null>(null);
    const inputs = useRef<(HTMLInputElement | null)[]>([]);

    if (!data || !cols || !flat.some(Boolean)) {
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );
    }

    const codes = [...new Set(flat.filter(Boolean))].sort((a, b) => a - b);
    const isGiven = (code: number) => String(code) in givens;
    const disabled = loading || solved;
    const complete = codes.every((code) => letters[code]);
    const activeCode = flat[active];

    function setLetter(code: number, letter: string) {
        if (isGiven(code)) return;
        const next = { ...letters };
        // A letter belongs to one code only: move it here from any other (non-given) code.
        if (letter) {
            const owner = Object.keys(next).find((k) => next[Number(k)] === letter);
            if (owner !== undefined && isGiven(Number(owner))) return;
            if (owner !== undefined) delete next[Number(owner)];
        }
        if (letter) next[code] = letter;
        else delete next[code];
        setLetters(next);
        onProgress?.(next);
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>, i: number) {
        const code = flat[i];
        if (isGiven(code)) return;
        if (/^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            setLetter(code, e.key.toUpperCase());
        } else if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            setLetter(code, '');
        }
    }

    function handleArrow(e: React.KeyboardEvent<HTMLInputElement>, i: number) {
        const deltas: Record<string, number> = {
            ArrowRight: 1,
            ArrowLeft: -1,
            ArrowDown: cols,
            ArrowUp: -cols,
        };
        if (!(e.key in deltas)) return;
        e.preventDefault();
        const delta = deltas[e.key];
        // Skip over black squares; stay within the row for left/right.
        for (let next = i + delta; next >= 0 && next < flat.length; next += delta) {
            if (Math.abs(delta) === 1 && Math.floor(next / cols) !== Math.floor(i / cols)) return;
            if (flat[next]) return void inputs.current[next]?.focus();
        }
    }

    function handleChange(i: number, value: string) {
        const code = flat[i];
        if (isGiven(code)) return;
        const letter = lastChar(value, letters[code] ?? '', /[^a-z]/gi);
        if (letter || !value) setLetter(code, letter);
    }

    const guess = flat.map((code) => (code ? (letters[code] ?? '') : '#')).join('');

    const errors = feedback?.guess === guess ? feedback.cells : [];
    const unused = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
        .split('')
        .filter((ch) => !Object.values(letters).includes(ch));

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!complete) return;
        setFeedback(null);
        const result = await onSubmit(guess);
        if (result) setFeedback({ guess, cells: result.error_cells ?? [] });
    }

    return (
        <>
            <div className="puzzle-prompt" data-testid="puzzle-question">
                {data.prompt}
            </div>

            <div
                style={{ ...gridStyle(cols), border: 'none', background: 'var(--bg)' }}
                data-testid="codeword-grid"
            >
                {flat.map((code, i) => {
                    if (!code) {
                        return (
                            <div
                                key={i}
                                style={{ aspectRatio: '1', minWidth: 0, background: 'var(--bg)' }}
                            />
                        );
                    }
                    return (
                        <div
                            key={i}
                            style={{
                                ...cellStyle(false, 'var(--bg)'),
                                minWidth: 0,
                                minHeight: 0,
                                boxSizing: 'border-box',
                                border: '1px solid rgba(78,204,163,0.5)',
                                backgroundColor: errors.includes(i)
                                    ? 'rgba(220,53,69,0.25)'
                                    : i === active
                                      ? 'rgba(78,204,163,0.3)'
                                      : code === activeCode
                                        ? 'rgba(78,204,163,0.12)'
                                        : 'var(--bg)',
                                boxShadow: i === active ? 'inset 0 0 0 2px var(--teal)' : undefined,
                            }}
                        >
                            <CellNumber number={code} />
                            <input
                                ref={(el) => {
                                    inputs.current[i] = el;
                                }}
                                value={letters[code] ?? ''}
                                onChange={(e) => handleChange(i, e.target.value)}
                                onKeyDown={(e) => {
                                    handleArrow(e, i);
                                    handleKeyDown(e, i);
                                }}
                                onFocus={() => setActive(i)}
                                disabled={disabled}
                                readOnly={isGiven(code)}
                                aria-label={`Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}, code ${code}`}
                                aria-invalid={errors.includes(i)}
                                data-testid={`codeword-cell-${i}`}
                                autoComplete="off"
                                autoCapitalize="characters"
                                spellCheck={false}
                                style={{
                                    position: 'absolute',
                                    inset: 0,
                                    width: '100%',
                                    minWidth: 0,
                                    height: '100%',
                                    minHeight: 0,
                                    boxSizing: 'border-box',
                                    background: 'transparent',
                                    border: 'none',
                                    textAlign: 'center',
                                    fontSize: '1.1em',
                                    textTransform: 'uppercase',
                                    caretColor: 'transparent',
                                    padding: 0,
                                    fontWeight: isGiven(code) ? 'bold' : undefined,
                                    color: isGiven(code) ? 'inherit' : 'var(--teal)',
                                }}
                            />
                        </div>
                    );
                })}
            </div>

            <div
                style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}
                data-testid="codeword-key"
            >
                {codes.map((code) => (
                    <span
                        key={code}
                        data-testid={`codeword-key-${code}`}
                        style={{
                            minWidth: 40,
                            padding: '2px 6px',
                            textAlign: 'center',
                            border: '1px solid var(--border)',
                            fontWeight: code === activeCode ? 'bold' : undefined,
                        }}
                    >
                        {code} {letters[code] ?? '·'}
                    </span>
                ))}
            </div>

            <p data-testid="codeword-unused">Unused letters: {unused.join(' ') || 'None'}</p>
            {errors.length > 0 && (
                <p role="status">Highlighted words or code assignments need another look.</p>
            )}
            {!solved && (
                <form onSubmit={handleSubmit}>
                    <button
                        type="submit"
                        className="action-btn"
                        disabled={loading || !complete}
                        data-testid="submit-btn"
                    >
                        <span className="gt">&gt;</span>
                        {loading ? 'Checking...' : 'Submit'}
                    </button>
                </form>
            )}
        </>
    );
}

/** Read-only filled grid for the result panel. */
export function CodewordSolution({ question, answer }: { question: string; answer: string }) {
    const data = parseQuestion<CodewordData>(question);
    if (!data) return null;
    return (
        <LetterGrid
            cols={data.cells[0].length}
            chars={answer}
            numbers={data.cells.flat()}
            testId="codeword-solution"
        />
    );
}
