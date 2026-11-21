'use client';

import { api, Puzzle } from '@/lib/api';
import PuzzleShell from '@/components/puzzle-types/PuzzleShell';

export default function PuzzleActions({
    puzzle,
    isLoggedIn,
    userId,
}: {
    puzzle: Puzzle;
    isLoggedIn: boolean;
    userId?: number | null;
}) {
    return (
        <PuzzleShell
            key={`${puzzle.id}:${userId ?? 'guest'}`}
            puzzle={puzzle}
            initialAttempt={puzzle.attempt}
            isLoggedIn={isLoggedIn}
            progressUserId={userId ?? (isLoggedIn ? undefined : null)}
            onAttempt={(guess, openedAt, penalties) =>
                api.puzzle.attempt(puzzle.id, guess, openedAt, penalties)
            }
            onHint={(hintsRevealed) => api.puzzle.hint(puzzle.id, hintsRevealed)}
            onGiveUp={() => api.puzzle.giveUp(puzzle.id)}
        />
    );
}
