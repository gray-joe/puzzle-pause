'use client';

import { useRef, useState } from 'react';
import { AttemptResult, Puzzle, ProgressEntries } from '@/lib/api';
import { parseQuestion } from './parseQuestion';
import { buildCrossword, CrosswordData, Direction } from './crossword';
import { CellNumber, cellStyle, gridStyle, LetterGrid, lastChar } from './grid';

const CELL_SIZE = 40;

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (guess: string) => Promise<AttemptResult | undefined>;
    loading: boolean;
    initialEntries?: ProgressEntries | null;
    onProgress?: (entries: ProgressEntries) => void;
}

export default function CrosswordPuzzle({
    puzzle,
    solved,
    onSubmit,
    loading,
    initialEntries,
    onProgress,
}: Props) {
    const data = parseQuestion<CrosswordData>(puzzle.question);
    const layout = data?.layout ?? [];
    const { cols, numbers, words } = buildCrossword(layout);
    const flat = layout.join('');
    const [letters, setLetters] = useState<string[]>(() =>
        Array.isArray(initialEntries) ? initialEntries : Array(flat.length).fill('')
    );
    const [active, setActive] = useState(-1);
    const [feedback, setFeedback] = useState<{ guess: string; cells: number[] } | null>(null);
    const [direction, setDirection] = useState<Direction>('across');
    const inputs = useRef<(HTMLInputElement | null)[]>([]);

    if (!data || !words.length) {
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );
    }

    const wordAt = (cell: number, dir: Direction) =>
        words.find((w) => w.direction === dir && w.cells.includes(cell));
    const activeWord = wordAt(active, direction) ?? wordAt(active, other(direction));
    const activeDirection = activeWord?.direction ?? direction;
    const disabled = loading || solved;

    function other(dir: Direction): Direction {
        return dir === 'across' ? 'down' : 'across';
    }

    function focus(cell: number) {
        if (cell < 0 || cell >= flat.length || flat[cell] !== '.') return;
        setActive(cell);
        inputs.current[cell]?.focus();
    }

    function step(cell: number, delta: number, dir: Direction) {
        const word = wordAt(cell, dir);
        if (!word) return;
        const next = word.cells[word.cells.indexOf(cell) + delta];
        if (next !== undefined) focus(next);
    }

    function handleFocus(cell: number) {
        setActive(cell);
        if (!wordAt(cell, direction)) setDirection(other(direction));
    }

    // On mousedown, before focus moves: only a press on the already-active cell toggles.
    function handleMouseDown(cell: number) {
        if (cell === active && wordAt(cell, other(direction))) setDirection(other(direction));
    }

    function setLetter(cell: number, letter: string) {
        const next = letters.map((l, i) => (i === cell ? letter : l));
        setLetters(next);
        onProgress?.(next);
        if (letter) step(cell, 1, activeDirection);
    }

    function handleChange(cell: number, value: string) {
        setLetter(cell, lastChar(value, letters[cell], /[^a-z]/gi));
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>, cell: number) {
        if (/^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            setLetter(cell, e.key.toUpperCase());
            return;
        }
        const moves: Record<string, [number, Direction]> = {
            ArrowRight: [1, 'across'],
            ArrowLeft: [-1, 'across'],
            ArrowDown: [cols, 'down'],
            ArrowUp: [-cols, 'down'],
        };
        if (e.key in moves) {
            e.preventDefault();
            const [delta, dir] = moves[e.key];
            if (dir !== activeDirection && wordAt(cell, dir)) {
                setDirection(dir);
                return;
            }
            // Skip over black squares; stay within the row for left/right.
            for (let next = cell + delta; next >= 0 && next < flat.length; next += delta) {
                if (dir === 'across' && Math.floor(next / cols) !== Math.floor(cell / cols)) return;
                if (flat[next] === '.') return focus(next);
            }
        } else if (e.key === 'Backspace') {
            e.preventDefault();
            if (letters[cell]) {
                setLetter(cell, '');
            } else {
                const word = wordAt(cell, activeDirection);
                const prev = word?.cells[word.cells.indexOf(cell) - 1];
                if (prev !== undefined) {
                    const next = letters.map((l, i) => (i === prev ? '' : l));
                    setLetters(next);
                    onProgress?.(next);
                    focus(prev);
                }
            }
        }
    }

    const guess = letters.map((l, i) => (flat[i] === '#' ? '#' : l)).join('');
    const complete = letters.every((l, i) => flat[i] === '#' || l);

    const errors = feedback?.guess === guess ? feedback.cells : [];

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

            <div className="sage-panel sage-crossword-tools">
                {!solved && (
                    <div className="sage-actions" role="group" aria-label="Clue direction">
                        {(['across', 'down'] as const).map((dir) => (
                            <button
                                key={dir}
                                type="button"
                                className="sage-secondary"
                                aria-pressed={activeDirection === dir}
                                disabled={disabled || !words.some((word) => word.direction === dir)}
                                onClick={() => {
                                    const next =
                                        wordAt(active, dir) ??
                                        words.find((word) => word.direction === dir);
                                    if (!next) return;
                                    setDirection(dir);
                                    if (!next.cells.includes(active)) {
                                        setActive(next.cells[0]);
                                        inputs.current[next.cells[0]]?.scrollIntoView?.({
                                            block: 'nearest',
                                            inline: 'nearest',
                                        });
                                    }
                                }}
                            >
                                {dir === 'across' ? 'Across' : 'Down'}
                            </button>
                        ))}
                    </div>
                )}
                {activeWord ? (
                    <p
                        className="sage-caption"
                        data-testid="crossword-active-clue"
                        aria-live="polite"
                    >
                        <strong>
                            {activeWord.number} {activeWord.direction}:{' '}
                        </strong>
                        {data.clues[activeWord.direction][activeWord.number]}
                    </p>
                ) : (
                    <p className="sage-caption">Select a square or choose a clue.</p>
                )}
            </div>

            <div className="sage-grid-scroll">
                <div
                    style={{
                        ...gridStyle(cols, CELL_SIZE),
                        minWidth: cols * 28,
                        border: 'none',
                        background: 'var(--bg)',
                    }}
                    data-testid="crossword-grid"
                >
                    {flat.split('').map((ch, i) => {
                        const border = '1px solid rgba(78,204,163,0.5)';
                        if (ch === '#') {
                            return (
                                <div
                                    key={i}
                                    style={{
                                        aspectRatio: '1',
                                        minWidth: 0,
                                        background: 'var(--bg)',
                                    }}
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
                                    border,
                                    backgroundColor: errors.includes(i)
                                        ? 'rgba(220,53,69,0.25)'
                                        : i === active
                                          ? 'rgba(78,204,163,0.3)'
                                          : activeWord?.cells.includes(i)
                                            ? 'rgba(78,204,163,0.12)'
                                            : 'var(--bg)',
                                    boxShadow:
                                        i === active ? 'inset 0 0 0 2px var(--teal)' : undefined,
                                }}
                            >
                                <CellNumber number={numbers[i]} />
                                <input
                                    ref={(el) => {
                                        inputs.current[i] = el;
                                    }}
                                    value={letters[i]}
                                    onChange={(e) => handleChange(i, e.target.value)}
                                    onKeyDown={(e) => handleKeyDown(e, i)}
                                    onFocus={() => handleFocus(i)}
                                    onMouseDown={() => handleMouseDown(i)}
                                    disabled={disabled}
                                    aria-label={`Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`}
                                    aria-invalid={errors.includes(i)}
                                    data-testid={`crossword-cell-${i}`}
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
                                    }}
                                />
                            </div>
                        );
                    })}
                </div>
            </div>

            <div
                style={{ display: 'flex', flexWrap: 'wrap', gap: 24, marginBottom: 16 }}
                data-testid="crossword-clues"
            >
                {(['across', 'down'] as const).map((dir) => (
                    <div key={dir} style={{ flex: '1 1 200px' }}>
                        <div style={{ color: 'var(--teal)', marginBottom: 6 }}>
                            {dir === 'across' ? 'Across' : 'Down'}
                        </div>
                        {words
                            .filter((w) => w.direction === dir)
                            .map((w) => (
                                <button
                                    key={w.number}
                                    type="button"
                                    onClick={() => {
                                        setDirection(dir);
                                        focus(w.cells[0]);
                                    }}
                                    disabled={disabled}
                                    style={{
                                        display: 'block',
                                        textAlign: 'left',
                                        background: 'none',
                                        border: 'none',
                                        padding: '6px 0',
                                        minHeight: 36,
                                        color: 'inherit',
                                        cursor: 'pointer',
                                        fontWeight: w === activeWord ? 'bold' : undefined,
                                    }}
                                >
                                    {w.number}. {data.clues[dir][w.number]}
                                </button>
                            ))}
                    </div>
                ))}
            </div>

            {errors.length > 0 && <p role="status">Highlighted squares need another look.</p>}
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
export function CrosswordSolution({ question, answer }: { question: string; answer: string }) {
    const data = parseQuestion<CrosswordData>(question);
    if (!data) return null;
    const { cols, numbers } = buildCrossword(data.layout);
    return (
        <LetterGrid
            cols={cols}
            cellSize={CELL_SIZE}
            chars={answer}
            numbers={numbers}
            testId="crossword-solution"
        />
    );
}
