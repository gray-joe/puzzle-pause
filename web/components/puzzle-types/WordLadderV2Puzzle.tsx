'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { AttemptResult, Puzzle, ProgressEntries } from '@/lib/api';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (guess: string) => Promise<AttemptResult | undefined>;
    loading: boolean;
    initialEntries?: ProgressEntries | null;
    onProgress?: (entries: ProgressEntries) => void;
}

type Row = { id: number; word: string };
type StepStatus = 'pending' | 'valid' | 'invalid';
type LetterHint = 'green' | 'amber' | 'grey';

function parseEndpoints(question: string): [string, string] | null {
    const words = question
        .split(',')
        .map((word) => word.trim().toLowerCase())
        .filter(Boolean);
    return words.length === 2 ? [words[0], words[1]] : null;
}

function countDiff(a: string, b: string): number {
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) diff++;
    }
    return diff;
}

/** Checks the step from `word` (full length) is a valid one-letter change from `prev`, without knowing the true answer. */
function stepStatus(word: string, prev: string, wordLength: number): StepStatus {
    if (word.length !== wordLength || prev.length !== wordLength) return 'pending';
    return countDiff(word, prev) === 1 ? 'valid' : 'invalid';
}

/** Wordle-style per-letter hint against the target word: green = right letter/spot, amber = right letter/wrong spot. */
function letterHints(word: string, target: string, wordLength: number): (LetterHint | undefined)[] {
    const hints: (LetterHint | undefined)[] = new Array(wordLength).fill(undefined);
    const remaining: Record<string, number> = {};
    for (let i = 0; i < wordLength; i++) {
        const letter = word[i];
        if (!letter) continue;
        if (letter === target[i]) {
            hints[i] = 'green';
        } else {
            remaining[target[i]] = (remaining[target[i]] ?? 0) + 1;
        }
    }
    for (let i = 0; i < wordLength; i++) {
        const letter = word[i];
        if (!letter || hints[i]) continue;
        if (remaining[letter] > 0) {
            hints[i] = 'amber';
            remaining[letter] -= 1;
        } else {
            hints[i] = 'grey';
        }
    }
    return hints;
}

function restoreRows(entries?: ProgressEntries | null): Row[] {
    return (Array.isArray(entries) && entries.length ? entries : ['']).map((word, id) => ({
        word,
        id,
    }));
}

export default function WordLadderV2Puzzle({
    puzzle,
    solved,
    onSubmit,
    loading,
    initialEntries,
    onProgress,
}: Props) {
    const endpoints = parseEndpoints(puzzle.question);
    const [rows, setRows] = useState<Row[]>(() => restoreRows(initialEntries));
    const [nextId, setNextId] = useState(() => rows.length);
    const inputs = useRef(new Map<number, HTMLInputElement>());
    const focusRow = useRef<number | null>(null);
    const descriptionId = useId();

    useEffect(() => {
        if (focusRow.current === null) return;
        inputs.current.get(focusRow.current)?.focus();
        focusRow.current = null;
    }, [rows]);

    useEffect(() => {
        const restored = restoreRows(initialEntries);
        setRows(restored);
        setNextId(restored.length);
    }, [puzzle.id, initialEntries]);

    if (!endpoints || endpoints[0].length !== endpoints[1].length) {
        return (
            <div className="puzzle-box error" data-testid="puzzle-question">
                Invalid word ladder
            </div>
        );
    }

    const [start, end] = endpoints;
    const wordLength = start.length;
    const statuses = rows.map((row, index) =>
        stepStatus(row.word, index === 0 ? start : rows[index - 1].word, wordLength)
    );
    const lastWord = rows[rows.length - 1].word;
    // The backend ignores one redundant destination row, but still requires an intermediate word.
    const finalStatus =
        lastWord === end && rows.length > 1 ? 'valid' : stepStatus(end, lastWord, wordLength);
    const finalMessage =
        lastWord === end
            ? 'Add an intermediate word before the destination.'
            : `Last word must change exactly one letter to ${end.toUpperCase()}.`;
    const canSubmit = statuses.every((status) => status === 'valid') && finalStatus === 'valid';

    function changeRows(next: Row[]) {
        setRows(next);
        onProgress?.(next.map(({ word }) => word));
    }

    function updateWord(id: number, value: string) {
        const word = value
            .replace(/[^a-z]/gi, '')
            .slice(0, wordLength)
            .toLowerCase();
        changeRows(rows.map((row) => (row.id === id ? { ...row, word } : row)));
    }

    function addRow(afterIndex: number) {
        if (loading || solved) return;
        focusRow.current = nextId;
        changeRows([
            ...rows.slice(0, afterIndex + 1),
            { id: nextId, word: '' },
            ...rows.slice(afterIndex + 1),
        ]);
        setNextId((id) => id + 1);
    }

    function removeRow(id: number) {
        if (loading || solved || rows.length === 1) return;
        const remaining = rows.filter((row) => row.id !== id);
        const index = rows.findIndex((row) => row.id === id);
        focusRow.current = remaining[Math.min(index, remaining.length - 1)].id;
        changeRows(remaining);
    }

    function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>, index: number) {
        if (event.key !== 'Enter' || loading || solved) return;
        event.preventDefault();
        addRow(index);
    }

    async function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (loading || solved || !canSubmit) return;
        await onSubmit(rows.map((row) => row.word).join(', '));
    }

    return (
        <>
            <div
                className="sage-panel sage-ladder"
                data-testid="puzzle-question"
                style={{ '--ladder-length': wordLength } as React.CSSProperties}
            >
                <WordRow word={start} label="Start" />
                {rows.map((row, index) => {
                    const status = statuses[index];
                    const hints = letterHints(row.word, end, wordLength);
                    return (
                        <div key={row.id} className="ladder-grid-row-wrap">
                            <div className="ladder-grid-row">
                                <span className="sage-ladder-label" aria-hidden="true">
                                    {String(index + 1).padStart(2, '0')}
                                </span>
                                <div className="ladder-grid">
                                    <div
                                        className={`ladder-grid-boxes ladder-grid-boxes--${status}`}
                                        data-testid={`ladder-v2-letters-${index}`}
                                        data-step-status={status}
                                    >
                                        {Array.from({ length: wordLength }).map(
                                            (_, letterIndex) => {
                                                const letter = row.word[letterIndex];
                                                const hint = hints[letterIndex];
                                                return (
                                                    <div
                                                        key={letterIndex}
                                                        className={`ladder-grid-box${
                                                            hint ? ` ladder-grid-box--${hint}` : ''
                                                        }`}
                                                        data-hint={hint}
                                                    >
                                                        {letter ? letter.toUpperCase() : ''}
                                                    </div>
                                                );
                                            }
                                        )}
                                    </div>
                                    <input
                                        className="ladder-grid-input"
                                        ref={(input) => {
                                            if (input) inputs.current.set(row.id, input);
                                            else inputs.current.delete(row.id);
                                        }}
                                        value={row.word}
                                        aria-invalid={
                                            status === 'invalid' ||
                                            (index === rows.length - 1 && finalStatus === 'invalid')
                                        }
                                        aria-describedby={
                                            [
                                                status === 'invalid'
                                                    ? `${descriptionId}-row-${row.id}`
                                                    : '',
                                                index === rows.length - 1 &&
                                                finalStatus === 'invalid'
                                                    ? `${descriptionId}-final`
                                                    : '',
                                            ]
                                                .filter(Boolean)
                                                .join(' ') || undefined
                                        }
                                        onChange={(event) => updateWord(row.id, event.target.value)}
                                        onKeyDown={(event) => handleKeyDown(event, index)}
                                        aria-label={`Ladder word ${index + 1}`}
                                        data-testid="ladder-v2-input"
                                        maxLength={wordLength}
                                        disabled={loading || solved}
                                        autoComplete="off"
                                        spellCheck={false}
                                    />
                                </div>
                                <div className="ladder-grid-actions">
                                    {index < rows.length - 1 && (
                                        <button
                                            type="button"
                                            className="sage-quiet sage-ladder-insert"
                                            onClick={() => addRow(index)}
                                            disabled={loading || solved}
                                            aria-label={`Add word after row ${index + 1}`}
                                            data-testid="add-ladder-row"
                                        >
                                            <span className="sr-only">Add word</span>
                                        </button>
                                    )}
                                    {rows.length > 1 && (
                                        <button
                                            type="button"
                                            className="sage-quiet sage-ladder-remove"
                                            onClick={() => removeRow(row.id)}
                                            disabled={loading || solved}
                                            aria-label={`Remove word ${index + 1}`}
                                            data-testid="remove-ladder-row"
                                        >
                                            −
                                        </button>
                                    )}
                                </div>
                            </div>
                            {status === 'invalid' && (
                                <div
                                    className="ladder-grid-hint ladder-grid-hint--error"
                                    data-testid={`ladder-v2-hint-${index}`}
                                    id={`${descriptionId}-row-${row.id}`}
                                >
                                    Must change exactly one letter from the word above
                                </div>
                            )}
                        </div>
                    );
                })}
                <button
                    type="button"
                    className="sage-quiet sage-ladder-add"
                    onClick={() => addRow(rows.length - 1)}
                    disabled={loading || solved}
                    aria-label={`Add word after row ${rows.length}`}
                    data-testid="add-ladder-row"
                >
                    Add word
                </button>
                <WordRow word={end} label="End" status={finalStatus} />
                <div
                    role="status"
                    className="ladder-grid-hint ladder-grid-hint--error"
                    id={`${descriptionId}-final`}
                    data-testid="ladder-v2-final-hint"
                >
                    {finalStatus === 'invalid' ? finalMessage : ''}
                </div>
                <p className="sage-board-status sage-ladder-status">
                    {canSubmit
                        ? 'Ready to check'
                        : `${rows.filter(({ word }) => word.length === wordLength).length} words entered`}
                </p>
            </div>
            {!solved && (
                <form onSubmit={handleSubmit}>
                    <button
                        type="submit"
                        className="sage-primary sage-full sage-puzzle-submit"
                        disabled={loading || !canSubmit}
                        data-testid="submit-btn"
                    >
                        {loading ? 'Checking…' : 'Check ladder'}
                        <span aria-hidden="true">→</span>
                    </button>
                </form>
            )}
        </>
    );
}

function WordRow({
    word,
    label,
    status = 'pending',
}: {
    word: string;
    label: string;
    status?: StepStatus;
}) {
    return (
        <div className="ladder-grid-row">
            <span className="sage-ladder-label">{label === 'End' ? 'Goal' : label}</span>
            <div className="ladder-fixed">
                <div
                    className={`ladder-grid-boxes ladder-grid-boxes--${status}`}
                    data-testid={`ladder-v2-${label.toLowerCase()}`}
                    data-step-status={status}
                >
                    {word.split('').map((letter, index) => (
                        <div key={index} className="ladder-grid-box ladder-grid-box--fixed">
                            {letter.toUpperCase()}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
