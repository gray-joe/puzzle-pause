'use client';

import { useState } from 'react';
import { Puzzle } from '@/lib/api';
import { parseQuestion } from './parseQuestion';
import { CanvasData, CanvasScene } from './canvas';
import { PuzzleArtwork } from './PuzzleArtwork';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    loading: boolean;
}

export default function CanvasPuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const data = parseQuestion<CanvasData>(puzzle.question);
    const [guess, setGuess] = useState('');

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!guess.trim()) return;
        onSubmit(guess.trim());
        setGuess('');
    }

    if (!data || !Array.isArray(data.shapes))
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );

    return (
        <>
            <div className="content-meta" data-testid="puzzle-question">
                {data.prompt}
            </div>
            <div style={{ marginBottom: 12 }} data-testid="canvas-scene">
                <PuzzleArtwork label="drawing">
                    <CanvasScene shapes={data.shapes} background={data.background} alt={data.alt} />
                </PuzzleArtwork>
            </div>
            {!solved && (
                <form
                    className="sage-play-stack sage-answer-fields sage-section"
                    onSubmit={handleSubmit}
                >
                    <label>
                        Your answer
                        <input
                            type="text"
                            value={guess}
                            onChange={(event) => setGuess(event.target.value)}
                            disabled={loading}
                            autoComplete="off"
                            data-testid="answer-input"
                        />
                    </label>
                    <button
                        type="submit"
                        className="sage-primary sage-full"
                        disabled={loading || !guess.trim()}
                        data-testid="submit-btn"
                    >
                        {loading ? 'Checking...' : 'Submit'}
                    </button>
                </form>
            )}
        </>
    );
}
