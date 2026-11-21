'use client';

import { useEffect, useRef, useState } from 'react';
import { Puzzle, ProgressEntries } from '@/lib/api';
import { parseQuestion } from './parseQuestion';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    loading: boolean;
    initialEntries?: ProgressEntries | null;
    onProgress?: (entries: ProgressEntries) => void;
}
interface MatchData {
    prompt: string;
    left: string[];
    right: string[];
}

export default function MatchPuzzle({
    puzzle,
    solved,
    onSubmit,
    loading,
    initialEntries,
    onProgress,
}: Props) {
    const data = parseQuestion<MatchData>(puzzle.question);
    // mapping[leftIdx] = rightIdx | null
    const [mapping, setMapping] = useState<(number | null)[]>(
        () =>
            data?.left.map((_, i) =>
                Array.isArray(initialEntries) && initialEntries[i] !== ''
                    ? Number(initialEntries[i])
                    : null
            ) ?? []
    );
    const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
    const firstRight = useRef<HTMLButtonElement>(null);
    const leftButtons = useRef<(HTMLButtonElement | null)[]>([]);
    const focusAnswers = useRef(false);

    useEffect(() => {
        if (focusAnswers.current && selectedLeft !== null) firstRight.current?.focus();
        focusAnswers.current = false;
    }, [selectedLeft]);

    function selectLeft(i: number) {
        if (solved || loading) return;
        setSelectedLeft(i === selectedLeft ? null : i);
    }

    function selectRight(j: number) {
        if (solved || loading || selectedLeft === null) return;
        const next = mapping.map((value, i) =>
            i === selectedLeft ? j : value === j ? null : value
        );
        setMapping(next);
        onProgress?.(next.map((value) => (value === null ? '' : String(value))));
        setSelectedLeft(null);
    }

    const rightUsed = new Set(mapping.filter((v) => v !== null) as number[]);

    function handleSubmit() {
        onSubmit(mapping.map((v) => v ?? '').join(','));
    }

    const allMatched = mapping.every((v) => v !== null);

    if (!data)
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );

    return (
        <>
            <div className="puzzle-prompt" data-testid="puzzle-question">
                {data.prompt}
            </div>
            <details style={{ marginTop: 12 }}>
                <summary>How to play</summary>
                <p>
                    Choose an item on the left, then its partner on the right. Each item has one
                    partner. Choose a different partner to change a match; reusing a partner removes
                    its previous match. Match all pairs to enable Submit Matches.
                </p>
                <p>
                    Using a keyboard, select with Enter or Space to move to the answers. After
                    choosing an answer, focus returns to your selected item.
                </p>
            </details>
            <div role="status" className="muted" style={{ marginTop: 8 }}>
                {selectedLeft === null
                    ? 'Choose an item on the left to start a match.'
                    : `${data.left[selectedLeft]} selected. Choose its partner on the right.`}
            </div>
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 12,
                    margin: '16px 0',
                }}
            >
                <div>
                    {data.left.map((item, i) => (
                        <button
                            key={i}
                            className={`action-btn${selectedLeft === i ? ' active' : ''}`}
                            ref={(button) => {
                                leftButtons.current[i] = button;
                            }}
                            aria-pressed={selectedLeft === i}
                            onClick={(event) => {
                                focusAnswers.current = event.detail === 0;
                                selectLeft(i);
                            }}
                            disabled={solved || loading}
                            style={{ marginBottom: 8 }}
                        >
                            <span className="gt">&gt;</span> {item}
                            {mapping[i] !== null && (
                                <span style={{ float: 'right', color: 'var(--teal)' }}>
                                    → {data.right[mapping[i]!]}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
                <div>
                    {data.right.map((item, j) => (
                        <button
                            key={j}
                            className={`action-btn${rightUsed.has(j) ? ' active' : ''}`}
                            ref={j === 0 ? firstRight : undefined}
                            onClick={(event) => {
                                if (event.detail === 0 && selectedLeft !== null)
                                    leftButtons.current[selectedLeft]?.focus();
                                selectRight(j);
                            }}
                            disabled={solved || loading || selectedLeft === null}
                            style={{ marginBottom: 8 }}
                        >
                            {item}
                        </button>
                    ))}
                </div>
            </div>
            {!solved && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <span role="status" className="muted" data-testid="match-progress">
                        {mapping.filter((value) => value !== null).length} of {data.left.length}{' '}
                        matched
                    </span>
                    <button
                        className="action-btn"
                        onClick={handleSubmit}
                        disabled={loading || !allMatched}
                        data-testid="submit-btn"
                        style={{ width: 'auto' }}
                    >
                        <span className="gt">&gt;</span>
                        {loading ? 'Checking...' : 'Submit Matches'}
                    </button>
                </div>
            )}
        </>
    );
}
