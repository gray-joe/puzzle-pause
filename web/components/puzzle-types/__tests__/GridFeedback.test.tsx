import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Puzzle } from '@/lib/api';
import CrosswordPuzzle from '../CrosswordPuzzle';
import CodewordPuzzle from '../CodewordPuzzle';
import SudokuPuzzle from '../SudokuPuzzle';

afterEach(cleanup);

const cases = [
    {
        type: 'crossword',
        Component: CrosswordPuzzle,
        question: {
            prompt: '',
            layout: ['...', '.#.', '...'],
            clues: { across: { 1: 'Pet', 3: 'Bow' }, down: { 1: 'Cab', 2: 'Tow' } },
        },
        entries: ['C', 'A', 'T', 'A', '', 'O', 'B', 'O', 'W'],
        guess: 'CATA#OBOW',
        key: 'X',
    },
    {
        type: 'codeword',
        Component: CodewordPuzzle,
        question: {
            prompt: '',
            cells: [
                [1, 2, 3],
                [2, 0, 4],
                [5, 4, 6],
            ],
            givens: { 2: 'A' },
        },
        entries: { 1: 'C', 2: 'A', 3: 'T', 4: 'O', 5: 'B', 6: 'W' },
        guess: 'CATA#OBOW',
        key: 'X',
    },
    {
        type: 'sudoku',
        Component: SudokuPuzzle,
        question: { prompt: '', grid: '0'.repeat(81) },
        entries: [
            ...'634915872915872634872634915349158726158726349726349158491587263587263491263491587',
        ],
        guess: '634915872915872634872634915349158726158726349726349158491587263587263491263491587',
        key: 'Backspace',
    },
];

describe.each(cases)(
    '$type submission feedback',
    ({ type, Component, question, entries, guess, key }) => {
        it('marks only returned errors and removes stale feedback after editing', async () => {
            const puzzle = {
                id: 1,
                puzzle_type: type,
                question: JSON.stringify(question),
            } as Puzzle;
            const onSubmit = vi.fn().mockResolvedValue({ correct: false, error_cells: [0, 2] });
            render(
                <Component
                    puzzle={puzzle}
                    initialEntries={entries}
                    solved={false}
                    loading={false}
                    onSubmit={onSubmit}
                />
            );
            const first = screen.getByTestId(`${type}-cell-0`);
            expect(first).toHaveAttribute('aria-invalid', 'false');
            fireEvent.click(screen.getByTestId('submit-btn'));
            await waitFor(() => expect(first).toHaveAttribute('aria-invalid', 'true'));
            expect(onSubmit).toHaveBeenCalledWith(guess);
            expect(screen.getByTestId(`${type}-cell-1`)).toHaveAttribute('aria-invalid', 'false');
            expect(screen.getByTestId(`${type}-cell-2`)).toHaveAttribute('aria-invalid', 'true');
            fireEvent.keyDown(first, { key });
            expect(first).toHaveAttribute('aria-invalid', 'false');
            expect(screen.getByTestId(`${type}-cell-2`)).toHaveAttribute('aria-invalid', 'false');
        });

        it('accepts older servers without cell feedback', async () => {
            const puzzle = {
                id: 1,
                puzzle_type: type,
                question: JSON.stringify(question),
            } as Puzzle;
            render(
                <Component
                    puzzle={puzzle}
                    initialEntries={entries}
                    solved={false}
                    loading={false}
                    onSubmit={async () => undefined}
                />
            );
            fireEvent.click(screen.getByTestId('submit-btn'));
            await waitFor(() =>
                expect(screen.getByTestId(`${type}-cell-0`)).toHaveAttribute(
                    'aria-invalid',
                    'false'
                )
            );
        });
    }
);
