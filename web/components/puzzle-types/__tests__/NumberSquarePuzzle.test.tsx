import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import NumberSquarePuzzle from '../NumberSquarePuzzle';
import { Puzzle } from '@/lib/api';

afterEach(cleanup);

const plus = [
    ['+', '+'],
    ['+', '+'],
    ['+', '+'],
];

const puzzle: Puzzle = {
    id: 1,
    puzzle_date: '2026-01-01',
    puzzle_type: 'number-square',
    puzzle_name: 'Test',
    question: JSON.stringify({
        prompt: 'Fill',
        cells: [1, null, 1, null, 1, null, 1, null, 1],
        row_ops: plus,
        col_ops: plus,
        row_results: [3, 3, 3],
        col_results: [3, 3, 3],
    }),
    hint: null,
    has_hint: false,
    puzzle_number: 1,
};

describe('NumberSquarePuzzle', () => {
    it('shows givens, only edits blanks, and submits all nine numbers', () => {
        const onSubmit = vi.fn(async () => undefined);
        render(
            <NumberSquarePuzzle
                puzzle={puzzle}
                solved={false}
                onSubmit={onSubmit}
                loading={false}
            />
        );

        expect(screen.queryByTestId('number-square-cell-0')).toBeNull();
        expect(screen.getByTestId('number-square-given-0').textContent).toBe('1');

        const submit = screen.getByTestId('submit-btn') as HTMLButtonElement;
        expect(submit.disabled).toBe(true);

        for (const cell of [1, 3, 5, 7]) {
            fireEvent.change(screen.getByTestId(`number-square-cell-${cell}`), {
                target: { value: 'x1y' },
            });
        }
        expect((screen.getByTestId('number-square-cell-1') as HTMLInputElement).value).toBe('1');
        expect(submit.disabled).toBe(false);
        fireEvent.click(submit);
        expect(onSubmit).toHaveBeenCalledWith('1,1,1,1,1,1,1,1,1');
    });
});
