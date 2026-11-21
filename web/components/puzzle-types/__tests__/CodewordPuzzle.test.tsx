import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CodewordPuzzle from '../CodewordPuzzle';
import { Puzzle } from '@/lib/api';

afterEach(cleanup);

const puzzle: Puzzle = {
    id: 1,
    puzzle_date: '2026-01-01',
    puzzle_type: 'codeword',
    puzzle_name: 'Test',
    question: JSON.stringify({
        prompt: 'Crack it',
        cells: [
            [1, 2, 3],
            [2, 0, 4],
            [5, 4, 6],
        ],
        givens: { '2': 'A', '4': 'O' },
    }),
    hint: null,
    has_hint: false,
    puzzle_number: 1,
};

describe('CodewordPuzzle', () => {
    it('matches crossword styling with uniform cells and borderless blocked spaces', async () => {
        render(
            <CodewordPuzzle puzzle={puzzle} solved={false} onSubmit={vi.fn()} loading={false} />
        );
        const grid = screen.getByTestId('codeword-grid');
        const blocked = grid.children[4] as HTMLElement;
        const cell = screen.getByTestId('codeword-cell-1');
        const repeated = screen.getByTestId('codeword-cell-3');
        const box = cell.parentElement!;

        expect(grid.style.background).toBe('var(--bg)');
        expect(grid.style.borderStyle).toBe('none');
        expect(blocked.style.background).toBe('var(--bg)');
        expect(blocked.style.border).toBe('');
        expect(blocked.style.aspectRatio).toBe(box.style.aspectRatio);
        expect(parseFloat(box.style.minWidth)).toBe(0);
        expect(cell.style.position).toBe('absolute');
        expect(parseFloat(cell.style.minWidth)).toBe(0);
        expect(box.style.border).toContain('78, 204, 163');

        await userEvent.click(cell);
        expect(box.style.backgroundColor).not.toBe('var(--bg)');
        expect(repeated.parentElement!.style.backgroundColor).not.toBe('var(--bg)');
        expect(box.style.backgroundColor).not.toBe(repeated.parentElement!.style.backgroundColor);
        expect(box.style.boxShadow).toContain('inset');
        await userEvent.click(repeated);
        expect(box.style.boxShadow).toBe('');
        expect(repeated.parentElement!.style.boxShadow).toContain('inset');
    });

    it('shares letters across a code, protects givens, and submits the full grid', () => {
        const onSubmit = vi.fn(async () => undefined);
        render(
            <CodewordPuzzle puzzle={puzzle} solved={false} onSubmit={onSubmit} loading={false} />
        );

        const submit = screen.getByTestId('submit-btn') as HTMLButtonElement;
        expect(submit.disabled).toBe(true);
        expect((screen.getByTestId('codeword-cell-3') as HTMLInputElement).value).toBe('A');

        fireEvent.keyDown(screen.getByTestId('codeword-cell-1'), { key: 'Z' });
        expect((screen.getByTestId('codeword-cell-1') as HTMLInputElement).value).toBe('A');

        for (const [cell, letter] of [
            [0, 'C'],
            [2, 'T'],
            [6, 'B'],
            [8, 'W'],
        ] as const) {
            fireEvent.keyDown(screen.getByTestId(`codeword-cell-${cell}`), { key: letter });
        }
        expect(submit.disabled).toBe(false);
        fireEvent.click(submit);
        expect(onSubmit).toHaveBeenCalledWith('CATA#OBOW');
        expect(screen.getByTestId('codeword-unused')).toHaveTextContent('Unused letters: D E F');
        fireEvent.keyDown(screen.getByTestId('codeword-cell-0'), { key: 'Backspace' });
        expect(screen.getByTestId('codeword-unused')).toHaveTextContent('Unused letters: C D E F');
    });
});
