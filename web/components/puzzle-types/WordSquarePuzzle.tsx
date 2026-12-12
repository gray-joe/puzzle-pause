'use client';

import { useRef, useState } from 'react';
import { AttemptResult, Puzzle } from '@/lib/api';
import { parseQuestion } from './parseQuestion';
import { cellStyle, gridStyle, LetterGrid, lastChar } from './grid';

const CELL_SIZE = 48;

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (guess: string) => Promise<AttemptResult | undefined>;
    loading: boolean;
}

interface WordSquareData {
    prompt: string;
    size: number;
    clues: string[];
}

export default function WordSquarePuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const data = parseQuestion<WordSquareData>(puzzle.question);
    const size = data?.size ?? 0;
    const [letters, setLetters] = useState<string[]>(() => Array(size * size).fill(''));
    const [active, setActive] = useState(-1);
    const inputs = useRef<(HTMLInputElement | null)[]>([]);

    if (!data || !size || data.clues.length !== size) {
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );
    }

    const disabled = loading || solved;
    const complete = letters.every(Boolean);
    const activeRow = Math.floor(active / size);
    const activeCol = active % size;

    // Row N and column N are the same word, so a letter fills both mirrored cells.
    function setLetter(cell: number, letter: string) {
        const mirror = (cell % size) * size + Math.floor(cell / size);
        setLetters((cur) => cur.map((l, i) => (i === cell || i === mirror ? letter : l)));
    }

    function focus(cell: number) {
        inputs.current[cell]?.focus();
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>, cell: number) {
        const col = cell % size;
        if (/^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            setLetter(cell, e.key.toUpperCase());
            if (col < size - 1) focus(cell + 1);
            return;
        }
        const moves: Record<string, number> = {
            ArrowRight: col < size - 1 ? 1 : 0,
            ArrowLeft: col > 0 ? -1 : 0,
            ArrowDown: cell < size * (size - 1) ? size : 0,
            ArrowUp: cell >= size ? -size : 0,
        };
        if (e.key in moves) {
            e.preventDefault();
            focus(cell + moves[e.key]);
        } else if (e.key === 'Backspace') {
            e.preventDefault();
            if (letters[cell]) setLetter(cell, '');
            else if (col > 0) {
                setLetter(cell - 1, '');
                focus(cell - 1);
            }
        }
    }

    function handleChange(cell: number, value: string) {
        const letter = lastChar(value, letters[cell], /[^a-z]/gi);
        if (!letter && value) return;
        setLetter(cell, letter);
        if (letter && cell % size < size - 1) focus(cell + 1);
    }

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (complete) onSubmit(letters.join(''));
    }

    return (
        <>
            <div className="puzzle-prompt" data-testid="puzzle-question">
                {data.prompt}
            </div>

            {active >= 0 && (
                <div className="sage-panel sage-caption" aria-live="polite">
                    <p>
                        Row {activeRow + 1} · {data.clues[activeRow]}
                    </p>
                    {activeCol !== activeRow && (
                        <p>
                            Column {activeCol + 1} · {data.clues[activeCol]}
                        </p>
                    )}
                </div>
            )}
            <div style={gridStyle(size, CELL_SIZE)} data-testid="word-square-grid">
                {letters.map((letter, i) => {
                    const row = Math.floor(i / size);
                    const col = i % size;
                    const background =
                        i === active || (row === activeCol && col === activeRow)
                            ? 'var(--sage-hero)'
                            : row === activeRow || col === activeRow
                              ? 'rgba(78,204,163,0.12)'
                              : undefined;
                    return (
                        <div
                            key={i}
                            style={{
                                ...cellStyle(false, background),
                                outline:
                                    i !== active && row === activeCol && col === activeRow
                                        ? '1px dashed var(--teal)'
                                        : undefined,
                            }}
                        >
                            <input
                                ref={(el) => {
                                    inputs.current[i] = el;
                                }}
                                value={letter}
                                onChange={(e) => handleChange(i, e.target.value)}
                                onKeyDown={(e) => handleKeyDown(e, i)}
                                onFocus={() => setActive(i)}
                                disabled={disabled}
                                aria-label={`Row ${row + 1}, column ${col + 1}`}
                                data-testid={`word-square-cell-${i}`}
                                autoComplete="off"
                                autoCapitalize="characters"
                                spellCheck={false}
                                style={{
                                    width: '100%',
                                    minWidth: 0,
                                    height: '100%',
                                    background: 'transparent',
                                    border: 'none',
                                    textAlign: 'center',
                                    fontSize: '1.2em',
                                    textTransform: 'uppercase',
                                    caretColor: 'transparent',
                                    padding: 0,
                                }}
                            />
                        </div>
                    );
                })}
            </div>

            <div style={{ marginBottom: 16 }} data-testid="word-square-clues">
                {data.clues.map((clue, n) => (
                    <div
                        key={n}
                        data-testid={`word-square-clue-${n + 1}`}
                        style={{
                            padding: '2px 0',
                            fontWeight:
                                active >= 0 && (n === activeRow || n === activeCol)
                                    ? 'bold'
                                    : undefined,
                        }}
                    >
                        {n + 1}. {clue}
                    </div>
                ))}
            </div>

            {!solved && (
                <form onSubmit={handleSubmit}>
                    <button
                        type="submit"
                        className="sage-primary sage-full"
                        disabled={loading || !complete}
                        data-testid="submit-btn"
                    >
                        {loading ? 'Checking...' : 'Submit'}
                    </button>
                </form>
            )}
        </>
    );
}

/** Read-only filled grid for the result panel. */
export function WordSquareSolution({ question, answer }: { question: string; answer: string }) {
    const size = parseQuestion<WordSquareData>(question)?.size;
    if (!size) return null;
    return (
        <LetterGrid cols={size} cellSize={CELL_SIZE} chars={answer} testId="word-square-solution" />
    );
}
