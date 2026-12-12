'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Puzzle } from '@/lib/api';
import { hasLocalPuzzleDraft } from '@/lib/usePuzzleProgress';

export default function TodayPuzzleLink({
    puzzle,
    userId,
}: {
    puzzle: Puzzle;
    userId: number | null;
}) {
    const [resume, setResume] = useState(false);
    useEffect(() => setResume(hasLocalPuzzleDraft(puzzle, userId)), [puzzle, userId]);

    const label =
        puzzle.attempt?.solved || puzzle.attempt?.gave_up
            ? 'View today’s result'
            : resume
              ? 'Resume puzzle'
              : 'Play today’s puzzle';

    return (
        <Link href="/puzzle" className="sage-primary">
            {label}
            <span aria-hidden="true">→</span>
        </Link>
    );
}
