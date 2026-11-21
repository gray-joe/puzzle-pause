import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PuzzleShell from '../PuzzleShell';
import { Puzzle } from '@/lib/api';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
beforeEach(() => localStorage.clear());
afterEach(cleanup);

const base: Puzzle = {
    id: 987,
    puzzle_date: '2026-01-01',
    puzzle_type: 'sudoku',
    puzzle_name: 'Test',
    question: JSON.stringify({ grid: '0'.repeat(81), prompt: 'Sudoku' }),
    hint: 'A hint',
    has_hint: true,
    total_hints: 1,
    puzzle_number: 1,
};
const cases = [
    { puzzle: base, cell: 'sudoku-cell-0', key: '7' },
    {
        puzzle: {
            ...base,
            puzzle_type: 'crossword',
            question: JSON.stringify({
                prompt: 'Mini',
                layout: ['...', '.#.', '...'],
                clues: { across: { 1: 'a', 3: 'b' }, down: { 1: 'c', 2: 'd' } },
            }),
        },
        cell: 'crossword-cell-0',
        key: 'B',
    },
    {
        puzzle: {
            ...base,
            puzzle_type: 'codeword',
            question: JSON.stringify({
                prompt: 'Codeword',
                cells: [
                    [1, 2],
                    [1, 0],
                ],
                givens: { '2': 'A' },
            }),
        },
        cell: 'codeword-cell-0',
        key: 'B',
    },
];

function mount(puzzle: Puzzle, archive = false) {
    return render(
        <PuzzleShell
            puzzle={puzzle}
            progressUserId={null}
            isArchive={archive}
            onAttempt={vi.fn()}
            onHint={vi.fn().mockResolvedValue({ hint: 'A hint', total_hints: 1 })}
            onGiveUp={vi
                .fn()
                .mockResolvedValue({ gave_up: true, score: 0, answer: '1'.repeat(81) })}
        />
    );
}

describe('puzzle autosave integration', () => {
    it.each(cases)(
        'restores $puzzle.puzzle_type entries when reopening in the archive',
        async ({ puzzle, cell, key }) => {
            const first = mount(puzzle);
            await screen.findByTestId(cell);
            fireEvent.keyDown(screen.getByTestId(cell), { key });
            expect(screen.getByTestId(cell)).toHaveValue(key);
            fireEvent.click(screen.getByTestId('hint-btn'));
            await screen.findByTestId('hint');
            const before = JSON.parse(localStorage.getItem('puzzle-progress:v1:guest:987')!);
            expect(before.metadata.hint_used).toBe(1);
            first.unmount();
            mount(puzzle, true);
            await waitFor(() => expect(screen.getByTestId(cell)).toHaveValue(key));
            expect(screen.getByTestId('hint')).toHaveTextContent('A hint');
            expect(screen.queryByTestId('hint-btn')).toBeNull();
            expect(
                JSON.parse(localStorage.getItem('puzzle-progress:v1:guest:987')!).metadata.opened_at
            ).toBe(before.metadata.opened_at);
        }
    );

    it('clears the draft after giving up', async () => {
        mount(base);
        await screen.findByTestId('sudoku-cell-0');
        fireEvent.keyDown(screen.getByTestId('sudoku-cell-0'), { key: '7' });
        expect(localStorage.getItem('puzzle-progress:v1:guest:987')).not.toBeNull();
        fireEvent.click(screen.getByTestId('give-up-btn'));
        await screen.findByTestId('result-panel');
        expect(localStorage.getItem('puzzle-progress:v1:guest:987')).toBeNull();
    });
});
