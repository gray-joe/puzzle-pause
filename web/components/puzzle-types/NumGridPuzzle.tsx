'use client';

import { useState } from 'react';
import { Puzzle } from '@/lib/api';
import { parseQuestion } from './parseQuestion';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    loading: boolean;
}
interface GridData {
    prompt: string;
    grid: (number | null)[];
}

export default function NumGridPuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const data = parseQuestion<GridData>(puzzle.question);
    const [guess, setGuess] = useState('');

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (loading || solved || !/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(guess)) return;
        onSubmit(guess.trim());
        setGuess('');
    }

    if (!data)
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );

    const valid = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(guess);

    return (
        <form onSubmit={handleSubmit} className="sage-play-stack">
            <div className="sage-puzzle-prompt" data-testid="puzzle-question">
                {data.prompt}
            </div>
            <div className="sage-panel sage-missing-grid" aria-label="Number grid">
                {data.grid.map((cell, index) =>
                    cell === null && !solved ? (
                        <input
                            key={index}
                            type="text"
                            aria-label="Missing number"
                            placeholder="?"
                            inputMode="decimal"
                            autoComplete="off"
                            data-testid="answer-input"
                            value={guess}
                            disabled={loading}
                            onChange={(event) => {
                                const value = event.target.value.replace(',', '.');
                                if (/^-?\d*\.?\d*$/.test(value)) setGuess(value);
                            }}
                        />
                    ) : (
                        <div key={index}>{cell ?? '?'}</div>
                    )
                )}
            </div>
            {!solved && (
                <div className="sage-actions">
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
                    <button
                        type="submit"
                        className="sage-primary"
                        disabled={loading || !valid}
                        data-testid="submit-btn"
                    >
                        {loading ? 'Checking…' : 'Check number'}
                    </button>
                </div>
            )}
        </form>
    );
}
