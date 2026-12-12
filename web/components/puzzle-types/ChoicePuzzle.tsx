'use client';

import { useState } from 'react';
import { Puzzle } from '@/lib/api';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    loading: boolean;
}

function parseChoice(question: string) {
    const parts = question.split('|');
    return { prompt: parts[0], options: parts.slice(1) };
}

const LETTERS = 'ABCDEFGHIJ';

export default function ChoicePuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const { prompt, options } = parseChoice(puzzle.question);
    const [selected, setSelected] = useState<number | null>(null);

    function handleSelect(i: number) {
        if (solved || loading) return;
        setSelected(i);
    }

    return (
        <>
            <div className="sage-panel sage-question" data-testid="puzzle-question">
                <div style={{ fontSize: '1.1em', whiteSpace: 'pre-wrap' }}>{prompt}</div>
            </div>
            <div className="sage-choice-list" role="group" aria-label="Answer options">
                {options.map((opt, i) => (
                    <button
                        key={i}
                        type="button"
                        aria-pressed={selected === i}
                        className={`choice-option${selected === i ? ' selected' : ''}`}
                        onClick={() => handleSelect(i)}
                        disabled={solved || loading}
                    >
                        <span className="gt">{LETTERS[i]}</span>
                        {'  '}
                        {opt}
                    </button>
                ))}
            </div>
            {!solved && (
                <button
                    className="sage-primary sage-full"
                    type="button"
                    data-testid="submit-btn"
                    disabled={loading || selected === null}
                    onClick={() => {
                        if (selected !== null && !loading) onSubmit(LETTERS[selected]);
                    }}
                >
                    {loading ? 'Checking…' : 'Check answer'}
                </button>
            )}
        </>
    );
}
