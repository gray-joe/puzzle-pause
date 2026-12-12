'use client';

import { useState } from 'react';
import { Puzzle } from '@/lib/api';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    loading: boolean;
}

function parseSteps(question: string) {
    return question.split(',').map((s) => s.trim());
}

export default function LadderPuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const steps = parseSteps(puzzle.question);
    const blanks = steps.reduce<number[]>((acc, s, i) => (s === '____' ? [...acc, i] : acc), []);
    const [guesses, setGuesses] = useState<Record<number, string>>({});

    function setGuess(i: number, val: string) {
        setGuesses((prev) => ({ ...prev, [i]: val }));
    }

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (solved || loading || blanks.some((index) => !guesses[index]?.trim())) return;
        onSubmit(blanks.map((index) => guesses[index].trim()).join(', '));
    }

    return (
        <form className="sage-play-stack" onSubmit={handleSubmit}>
            <div className="sage-panel sage-legacy-ladder" data-testid="puzzle-question">
                {steps.map((step, index) => (
                    <div className="sage-legacy-step" key={index}>
                        <span aria-hidden="true">
                            {index === 0
                                ? 'Start'
                                : index === steps.length - 1
                                  ? 'Goal'
                                  : index + 1}
                        </span>
                        {step === '____' && !solved ? (
                            <input
                                type="text"
                                value={guesses[index] ?? ''}
                                onChange={(event) => setGuess(index, event.target.value)}
                                placeholder="Enter word"
                                aria-label={`Step ${index + 1}`}
                                autoComplete="off"
                                spellCheck={false}
                                disabled={loading}
                                data-testid="answer-input"
                            />
                        ) : (
                            <strong>{step}</strong>
                        )}
                    </div>
                ))}
            </div>
            {!solved && (
                <button
                    type="submit"
                    className="sage-primary sage-full"
                    data-testid="submit-btn"
                    disabled={loading || blanks.some((index) => !guesses[index]?.trim())}
                >
                    {loading ? 'Checking…' : 'Check ladder'}
                </button>
            )}
        </form>
    );
}
