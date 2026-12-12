'use client';

import { Puzzle } from '@/lib/api';
import { parseQuestion } from './parseQuestion';
import { PuzzleTextForm } from './PuzzleTextAnswer';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    loading: boolean;
    hint: string | null;
    hintsRevealed: number;
    onHint: () => Promise<boolean>;
    canRevealClue: boolean;
}

interface ClueRevealData {
    prompt: string;
    clues: string[];
}

export default function ClueRevealPuzzle({
    puzzle,
    solved,
    onSubmit,
    loading,
    hint,
    hintsRevealed,
    onHint,
    canRevealClue,
}: Props) {
    const data = parseQuestion<ClueRevealData>(puzzle.question);
    if (!data)
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );

    const additionalClues = hint ? hint.split('|').slice(0, hintsRevealed) : [];
    const allClues = [data.clues[0], ...additionalClues];

    return (
        <>
            <div
                className="content-meta"
                data-testid="puzzle-question"
                style={{ marginBottom: 12, fontSize: '1.2rem', color: 'var(--text-bright)' }}
            >
                {data.prompt}
            </div>
            <div className="sage-play-stack" aria-live="polite">
                {allClues.map((clue, i) => (
                    <div
                        key={i}
                        className="sage-panel"
                        data-testid={`clue-${i}`}
                        style={{
                            marginBottom: 8,
                            padding: '8px 12px',
                            border: '1px solid var(--border)',
                            borderRadius: 4,
                            color: 'var(--text-bright)',
                            fontSize: '0.95rem',
                        }}
                    >
                        <span style={{ color: 'var(--muted)', marginRight: 8 }}>#{i + 1}</span>
                        {clue}
                    </div>
                ))}
            </div>
            {!solved && (
                <div className="sage-section sage-play-stack">
                    {canRevealClue && (
                        <button
                            type="button"
                            className="sage-secondary"
                            data-testid="hint-btn"
                            disabled={loading}
                            onClick={() => void onHint()}
                        >
                            Reveal next clue (-10 pts)
                        </button>
                    )}
                    <PuzzleTextForm loading={loading} onSubmit={onSubmit} />
                </div>
            )}
        </>
    );
}
