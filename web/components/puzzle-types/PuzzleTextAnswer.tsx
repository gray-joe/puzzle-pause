'use client';

import { useState, type FormEvent } from 'react';
import type { Puzzle } from '@/lib/api';
import { sanitizePuzzleHtml } from '@/lib/sanitize';

export function PuzzleTextAnswer({
    puzzle,
    solved,
    onSubmit,
    loading,
    numeric = false,
}: {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (guess: string) => void;
    loading: boolean;
    numeric?: boolean;
}) {
    return (
        <div className="sage-play-stack">
            <div
                className={`sage-panel sage-question${numeric ? ' sage-math-question' : ''}`}
                data-testid="puzzle-question"
                dangerouslySetInnerHTML={{ __html: sanitizePuzzleHtml(puzzle.question) }}
            />
            {!solved && <PuzzleTextForm loading={loading} onSubmit={onSubmit} numeric={numeric} />}
        </div>
    );
}

export function PuzzleTextForm({
    loading,
    onSubmit,
    numeric = false,
}: {
    loading: boolean;
    onSubmit: (guess: string) => void;
    numeric?: boolean;
}) {
    const [guess, setGuess] = useState('');
    const valid = numeric ? /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(guess) : !!guess.trim();
    function submit(event: FormEvent) {
        event.preventDefault();
        if (loading || !valid) return;
        onSubmit(guess.trim());
        setGuess('');
    }
    return (
        <form className="sage-play-stack sage-answer-fields" onSubmit={submit}>
            <div className="sage-answer-entry">
                <label>
                    Your answer
                    <input
                        type="text"
                        value={guess}
                        placeholder="Your answer..."
                        inputMode={numeric ? 'decimal' : 'text'}
                        disabled={loading}
                        autoComplete="off"
                        spellCheck={false}
                        data-testid="answer-input"
                        onChange={(event) => {
                            const value = numeric
                                ? event.target.value.replace(',', '.')
                                : event.target.value;
                            if (!numeric || /^-?\d*\.?\d*$/.test(value)) setGuess(value);
                        }}
                    />
                </label>
                {numeric && (
                    <button
                        type="button"
                        className="sage-secondary"
                        aria-label="Toggle minus sign"
                        disabled={loading}
                        onClick={() =>
                            setGuess((previous) =>
                                previous.startsWith('-') ? previous.slice(1) : '-' + previous
                            )
                        }
                    >
                        −
                    </button>
                )}
            </div>
            <button
                className="sage-primary sage-full"
                type="submit"
                data-testid="submit-btn"
                disabled={loading || !valid}
            >
                {loading ? 'Checking…' : 'Check answer'}
            </button>
        </form>
    );
}
