import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import WordSquarePuzzle from '../WordSquarePuzzle';
import { Puzzle } from '@/lib/api';

afterEach(cleanup);

const puzzle: Puzzle = {
    id: 1,
    puzzle_date: '2026-01-01',
    puzzle_type: 'word-square',
    puzzle_name: 'Test',
    question: JSON.stringify({ prompt: 'Fill', size: 3, clues: ['a', 'b', 'c'] }),
    hint: null,
    has_hint: false,
    puzzle_number: 1,
};

describe('WordSquarePuzzle', () => {
    it('mirrors letters across the diagonal and submits the full grid', () => {
        const onSubmit = vi.fn(async () => undefined);
        render(
            <WordSquarePuzzle puzzle={puzzle} solved={false} onSubmit={onSubmit} loading={false} />
        );

        const submit = screen.getByTestId('submit-btn') as HTMLButtonElement;
        expect(submit.disabled).toBe(true);

        // THE / HER / ERA: only the upper triangle is typed.
        for (const [cell, letter] of [
            [0, 'T'],
            [1, 'H'],
            [2, 'E'],
            [4, 'E'],
            [5, 'R'],
            [8, 'A'],
        ] as const) {
            fireEvent.keyDown(screen.getByTestId(`word-square-cell-${cell}`), { key: letter });
        }
        expect((screen.getByTestId('word-square-cell-3') as HTMLInputElement).value).toBe('H');
        expect(submit.disabled).toBe(false);
        fireEvent.click(submit);
        expect(onSubmit).toHaveBeenCalledWith('THEHERERA');
    });
});
