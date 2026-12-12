'use client';

import { useId, useRef, useState } from 'react';
import { AttemptResult, Puzzle, ProgressEntries } from '@/lib/api';
import { sudokuConflicts } from '@/lib/sudoku';
import { parseQuestion } from './parseQuestion';
import { cellStyle, gridStyle, LetterGrid, lastChar } from './grid';

const CELL_SIZE = 45;
const thick = '3px solid var(--text)';

// Heavier lines between the 3×3 boxes.
const boxBorders = (i: number): React.CSSProperties => ({
    borderRightWidth: i % 9 === 2 || i % 9 === 5 ? 3 : 1,
    borderRightColor: i % 9 === 2 || i % 9 === 5 ? 'var(--text)' : 'var(--border)',
    borderBottomWidth: Math.floor(i / 9) === 2 || Math.floor(i / 9) === 5 ? 3 : 1,
    borderBottomColor:
        Math.floor(i / 9) === 2 || Math.floor(i / 9) === 5 ? 'var(--text)' : 'var(--border)',
});

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (guess: string) => Promise<AttemptResult | undefined>;
    loading: boolean;
    initialEntries?: ProgressEntries | null;
    onProgress?: (entries: ProgressEntries) => void;
}

interface SudokuData {
    prompt: string;
    grid: string;
}

export default function SudokuPuzzle({
    puzzle,
    solved,
    onSubmit,
    loading,
    initialEntries,
    onProgress,
}: Props) {
    const data = parseQuestion<SudokuData>(puzzle.question);
    const grid = data?.grid ?? '';
    const [digits, setDigits] = useState<string[]>(() =>
        Array.isArray(initialEntries)
            ? initialEntries
            : grid.split('').map((ch) => (ch === '0' ? '' : ch))
    );
    const inputs = useRef<(HTMLInputElement | null)[]>([]);
    const [activeCell, setActiveCell] = useState<number | null>(null);
    const [noteMode, setNoteMode] = useState(false);
    const [notes, setNotes] = useState<Record<number, string[]>>({});
    const [feedback, setFeedback] = useState<{ guess: string; cells: number[] } | null>(null);
    const guess = digits.join('');
    const errors = feedback?.guess === guess ? feedback.cells : [];
    const conflicts = sudokuConflicts(digits);
    const conflictCount = conflicts.filter(Boolean).length;
    const descriptionId = useId();

    if (!data || !/^[0-9]{81}$/.test(grid)) {
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );
    }

    const disabled = loading || solved;
    const complete = digits.every(Boolean);
    const editable = activeCell !== null && grid[activeCell] === '0' && !disabled;
    const emptyActive = editable && !digits[activeCell];
    const filled = digits.filter((value, index) => value && grid[index] === '0').length;
    const emptyCount = grid.split('').filter((value) => value === '0').length;

    function set(i: number, digit: string) {
        if (disabled || grid[i] !== '0') return;
        if (noteMode && digit) {
            if (digits[i]) return;
            setNotes((previous) => {
                const candidates = previous[i] ?? [];
                return {
                    ...previous,
                    [i]: candidates.includes(digit)
                        ? candidates.filter((value) => value !== digit)
                        : [...candidates, digit].sort(),
                };
            });
            return;
        }
        if (notes[i]?.length) setNotes((previous) => ({ ...previous, [i]: [] }));
        const next = digits.map((d, k) => (k === i ? digit : d));
        setDigits(next);
        if (next[i] !== digits[i]) onProgress?.(next);
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>, i: number) {
        if (/^[1-9]$/.test(e.key)) {
            e.preventDefault();
            set(i, e.key);
        } else if (e.key === 'Backspace' || e.key === 'Delete') {
            e.preventDefault();
            set(i, '');
        } else {
            const moves: Record<string, number> = {
                ArrowRight: i % 9 < 8 ? 1 : 0,
                ArrowLeft: i % 9 > 0 ? -1 : 0,
                ArrowDown: i < 72 ? 9 : 0,
                ArrowUp: i >= 9 ? -9 : 0,
            };
            if (e.key in moves) {
                e.preventDefault();
                inputs.current[i + moves[e.key]]?.focus();
            }
        }
    }

    function handleChange(i: number, value: string) {
        const digit = lastChar(value, digits[i], /[^1-9]/g);
        if (digit || !value) set(i, digit);
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!complete) return;
        setFeedback(null);
        const result = await onSubmit(guess);
        if (result) setFeedback({ guess, cells: result.error_cells ?? [] });
    }

    const isRelated = (i: number) =>
        activeCell !== null &&
        (Math.floor(i / 9) === Math.floor(activeCell / 9) ||
            i % 9 === activeCell % 9 ||
            (Math.floor(i / 27) === Math.floor(activeCell / 27) &&
                Math.floor((i % 9) / 3) === Math.floor((activeCell % 9) / 3)));
    return (
        <>
            <div className="sage-panel sage-sudoku">
                <div className="sage-puzzle-prompt" data-testid="puzzle-question">
                    {data.prompt}
                </div>
                <div className="sage-between sage-board-status">
                    <strong className="sage-solved">
                        {filled} / {emptyCount} filled
                    </strong>
                    {activeCell !== null && (
                        <span>
                            Row {Math.floor(activeCell / 9) + 1} · Col {(activeCell % 9) + 1}
                        </span>
                    )}
                </div>
                <div
                    className="sage-sudoku-grid"
                    style={{ ...gridStyle(9, CELL_SIZE), border: thick }}
                    data-testid="sudoku-grid"
                >
                    {grid.split('').map((ch, i) => (
                        <div key={i} style={{ ...cellStyle(), ...boxBorders(i) }}>
                            <input
                                ref={(el) => {
                                    inputs.current[i] = el;
                                }}
                                value={digits[i]}
                                onChange={(e) => handleChange(i, e.target.value)}
                                onKeyDown={(e) => handleKeyDown(e, i)}
                                onFocus={() => setActiveCell(i)}
                                disabled={disabled}
                                readOnly={ch !== '0'}
                                aria-label={`Row ${Math.floor(i / 9) + 1}, column ${(i % 9) + 1}`}
                                aria-invalid={!!conflicts[i] || errors.includes(i)}
                                aria-describedby={
                                    [
                                        conflicts[i] ? `${descriptionId}-conflict-${i}` : '',
                                        errors.includes(i) ? `${descriptionId}-submitted` : '',
                                    ]
                                        .filter(Boolean)
                                        .join(' ') || undefined
                                }
                                data-testid={`sudoku-cell-${i}`}
                                data-highlighted={isRelated(i) || undefined}
                                inputMode="none"
                                autoComplete="off"
                                style={{
                                    width: '100%',
                                    minWidth: 0,
                                    height: '100%',
                                    background:
                                        conflicts[i] || errors.includes(i)
                                            ? 'var(--sage-danger, rgba(220,53,69,0.25))'
                                            : activeCell === i
                                              ? 'var(--sage-tint, rgba(78,204,163,0.3))'
                                              : isRelated(i)
                                                ? 'var(--sage-cell, rgba(78,204,163,0.12))'
                                                : 'transparent',
                                    boxShadow:
                                        activeCell === i
                                            ? 'inset 0 0 0 2px var(--teal)'
                                            : undefined,
                                    border: 'none',
                                    textAlign: 'center',
                                    fontSize: '1.2em',
                                    padding: 0,
                                    caretColor: 'transparent',
                                    fontWeight: ch !== '0' ? 'bold' : undefined,
                                    color: ch !== '0' ? 'inherit' : 'var(--teal)',
                                }}
                            />
                            {!digits[i] && !!notes[i]?.length && (
                                <span
                                    className="sage-sudoku-notes"
                                    aria-label={'Notes: ' + notes[i].join(', ')}
                                >
                                    {Array.from({ length: 9 }, (_, index) => {
                                        const digit = String(index + 1);
                                        return (
                                            <span key={digit}>
                                                {notes[i].includes(digit) ? digit : ''}
                                            </span>
                                        );
                                    })}
                                </span>
                            )}
                            {conflicts[i] && (
                                <span id={`${descriptionId}-conflict-${i}`} hidden>
                                    {conflicts[i]}
                                </span>
                            )}
                        </div>
                    ))}
                </div>

                {!solved && (
                    <div className="sage-sudoku-pad" role="group" aria-label="Number pad">
                        {Array.from({ length: 9 }, (_, index) => String(index + 1)).map((digit) => (
                            <button
                                key={digit}
                                type="button"
                                className="sage-secondary"
                                disabled={!editable || (noteMode && !emptyActive)}
                                onClick={() => {
                                    if (activeCell !== null) set(activeCell, digit);
                                }}
                            >
                                {digit}
                            </button>
                        ))}
                        <button
                            type="button"
                            className="sage-secondary"
                            disabled={
                                !editable ||
                                activeCell === null ||
                                !(digits[activeCell] || notes[activeCell]?.length)
                            }
                            onClick={() => {
                                if (activeCell !== null) set(activeCell, '');
                            }}
                        >
                            Erase
                        </button>
                    </div>
                )}

                <div className="sage-between sage-sudoku-tools">
                    <p
                        role="status"
                        data-testid="sudoku-conflicts"
                        className={conflictCount ? 'sage-board-status error' : 'sage-board-status'}
                    >
                        {conflictCount
                            ? `${conflictCount} cells have duplicate digits. ${(activeCell === null ? '' : conflicts[activeCell]) || 'Check the affected rows, columns or boxes.'}`
                            : 'No duplicate digits.'}
                    </p>
                    {!solved && (
                        <button
                            type="button"
                            className="sage-secondary"
                            aria-pressed={noteMode}
                            disabled={disabled}
                            onClick={() => setNoteMode(!noteMode)}
                        >
                            Notes
                        </button>
                    )}
                </div>
                {errors.length > 0 && (
                    <p id={`${descriptionId}-submitted`} role="status">
                        Submitted errors: highlighted squares need another look.
                    </p>
                )}
            </div>
            {!solved && (
                <form onSubmit={handleSubmit}>
                    <button
                        type="submit"
                        className="sage-primary sage-full sage-puzzle-submit"
                        disabled={loading || !complete}
                        data-testid="submit-btn"
                    >
                        {loading ? 'Checking…' : 'Check grid'}
                        <span aria-hidden="true">→</span>
                    </button>
                </form>
            )}
        </>
    );
}

/** Read-only filled grid for the result panel. */
export function SudokuSolution({ answer }: { answer: string }) {
    return (
        <LetterGrid
            cols={9}
            cellSize={CELL_SIZE}
            chars={answer}
            cellExtra={boxBorders}
            testId="sudoku-solution"
        />
    );
}
