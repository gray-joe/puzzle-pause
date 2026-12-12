'use client';

import type { Puzzle } from '@/lib/api';
import { PuzzleTextAnswer } from './PuzzleTextAnswer';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    loading: boolean;
}

export default function WordPuzzle(props: Props) {
    return <PuzzleTextAnswer {...props} />;
}
