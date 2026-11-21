'use client';

import { useState } from 'react';
import { Puzzle } from '@/lib/api';
import { parseQuestion } from './parseQuestion';
import { CanvasData, CanvasScene } from './canvas';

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
                <CanvasScene shapes={data.shapes} background={data.background} alt={data.alt} />
            </div>
            {!solved && (
                <form onSubmit={handleSubmit}>
                    <div className="action-btn">
                        <span className="gt">&gt;</span>
                        <input
                            type="text"
                            value={guess}
                            onChange={(e) => setGuess(e.target.value)}
                            placeholder="Your answer..."
                            disabled={loading}
                            autoFocus
                            data-testid="answer-input"
                            style={{
                                background: 'transparent',
                                border: 'none',
                                width: 'calc(100% - 30px)',
                            }}
                        />
                    </div>
                    <button
                        type="submit"
                        className="action-btn"
                        disabled={loading || !guess.trim()}
                        data-testid="submit-btn"
                    >
                        <span className="gt">&gt;</span>
                        {loading ? 'Checking...' : 'Submit'}
                    </button>
                </form>
            )}
        </>
    );
}
