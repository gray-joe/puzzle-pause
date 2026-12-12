import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import SudokuPuzzle, { SudokuSolution } from '../SudokuPuzzle';
import { Puzzle } from '@/lib/api';

afterEach(cleanup);

const ANSWER = '634915872915872634872634915349158726158726349726349158491587263587263491263491587';
const GRID = '000010002005000600870000005340100026100000040000009008400000000087003090203400080';

const puzzle: Puzzle = {
    id: 1,
    puzzle_date: '2026-01-01',
    puzzle_type: 'sudoku',
    puzzle_name: 'Test',
    question: JSON.stringify({ prompt: 'Sudoku', grid: GRID }),
    hint: null,
    has_hint: false,
    puzzle_number: 1,
};

describe('SudokuPuzzle', () => {
    it.each([
        [5, 'row 1'],
        [45, 'column 1'],
        [10, 'box 1'],
    ])(
        'flags duplicates with givens as they are entered at %i (%s), without blocking or submitting',
        (index, unit) => {
            const givenGrid = '7' + '0'.repeat(80);
            const onSubmit = vi.fn();
            const onProgress = vi.fn();
            render(
                <SudokuPuzzle
                    puzzle={{
                        ...puzzle,
                        question: JSON.stringify({ prompt: '', grid: givenGrid }),
                    }}
                    solved={false}
                    loading={false}
                    onSubmit={onSubmit}
                    onProgress={onProgress}
                />
            );
            const given = screen.getByTestId('sudoku-cell-0');
            const entry = screen.getByTestId(`sudoku-cell-${index}`);
            act(() => entry.focus());
            fireEvent.change(entry, { target: { value: '7' } });
            expect(entry).toHaveValue('7');
            for (const cell of [given, entry]) {
                expect(cell).toHaveAttribute('aria-invalid', 'true');
                expect(cell).toHaveAccessibleDescription(`Duplicate 7 in ${unit}.`);
            }
            expect(given).toHaveAttribute('readonly');
            expect(screen.getByTestId('sudoku-conflicts')).toHaveTextContent(
                `2 cells have duplicate digits. Duplicate 7 in ${unit}.`
            );
            expect(onProgress).toHaveBeenLastCalledWith(expect.arrayContaining(['7']));
            expect(onSubmit).not.toHaveBeenCalled();
            fireEvent.keyDown(entry, { key: 'Backspace' });
            expect(entry).toHaveAttribute('aria-invalid', 'false');
            expect(given).toHaveAttribute('aria-invalid', 'false');
            expect(screen.getByTestId('sudoku-conflicts')).toHaveTextContent(
                'No duplicate digits.'
            );
        }
    );

    it('computes conflicts from restored entries and clears all affected cells on correction', () => {
        const entries = Array<string>(81).fill('');
        for (const index of [0, 1, 9, 10]) entries[index] = '7';
        render(
            <SudokuPuzzle
                puzzle={{
                    ...puzzle,
                    question: JSON.stringify({ prompt: '', grid: '0'.repeat(81) }),
                }}
                initialEntries={entries}
                solved={false}
                loading={false}
                onSubmit={vi.fn()}
            />
        );
        const first = screen.getByTestId('sudoku-cell-0');
        expect(first).toHaveAccessibleDescription(
            'Duplicate 7 in row 1. Duplicate 7 in column 1. Duplicate 7 in box 1.'
        );
        expect(screen.getByTestId('sudoku-cell-2')).toHaveAttribute('aria-invalid', 'false');
        for (const index of [1, 9, 10])
            fireEvent.keyDown(screen.getByTestId(`sudoku-cell-${index}`), { key: 'Delete' });
        expect(first).toHaveAttribute('aria-invalid', 'false');
        expect(first).not.toHaveAttribute('aria-describedby');
    });

    it('keeps live conflicts distinct from submitted errors and allows a complete conflicting grid to submit', async () => {
        const entries = [...ANSWER];
        entries[0] = '3';
        const onSubmit = vi.fn().mockResolvedValue({ correct: false, error_cells: [80] });
        render(
            <SudokuPuzzle
                puzzle={{
                    ...puzzle,
                    question: JSON.stringify({ prompt: '', grid: '0'.repeat(81) }),
                }}
                initialEntries={entries}
                solved={false}
                loading={false}
                onSubmit={onSubmit}
            />
        );
        expect(screen.getByTestId('sudoku-cell-0')).toHaveAttribute('aria-invalid', 'true');
        expect(screen.getByTestId('submit-btn')).toBeEnabled();
        fireEvent.click(screen.getByTestId('submit-btn'));
        await waitFor(() =>
            expect(screen.getByTestId('sudoku-cell-80')).toHaveAccessibleDescription(
                'Submitted errors: highlighted squares need another look.'
            )
        );
        fireEvent.keyDown(screen.getByTestId('sudoku-cell-0'), { key: '6' });
        expect(screen.getByTestId('sudoku-cell-0')).toHaveAttribute('aria-invalid', 'false');
        expect(screen.getByTestId('sudoku-cell-80')).toHaveAttribute('aria-invalid', 'false');
    });

    it('does not flag a wrong digit that creates no visible conflict', () => {
        render(
            <SudokuPuzzle
                puzzle={{
                    ...puzzle,
                    question: JSON.stringify({ prompt: '', grid: '0'.repeat(81) }),
                }}
                solved={false}
                loading={false}
                onSubmit={vi.fn()}
            />
        );
        const first = screen.getByTestId('sudoku-cell-0');
        fireEvent.keyDown(first, { key: '7' });
        expect(first).toHaveValue('7');
        expect(first).toHaveAttribute('aria-invalid', 'false');
    });
    it('uses prominent dividers only between 3x3 boxes in the puzzle and solution', () => {
        render(
            <>
                <SudokuPuzzle puzzle={puzzle} solved={false} onSubmit={vi.fn()} loading={false} />
                <SudokuSolution answer={ANSWER} />
            </>
        );
        for (const testId of ['sudoku-grid', 'sudoku-solution']) {
            const cells = screen.getByTestId(testId).children;
            for (let i = 0; i < 81; i++) {
                const style = (cells[i] as HTMLElement).style;
                expect(style.borderRight.includes('3px')).toBe(i % 9 === 2 || i % 9 === 5);
                const row = Math.floor(i / 9);
                expect(style.borderBottom.includes('3px')).toBe(row === 2 || row === 5);
            }
        }
    });

    it('highlights the selected cell and its row/column, retaining selection on blur', () => {
        render(<SudokuPuzzle puzzle={puzzle} solved={false} onSubmit={vi.fn()} loading={false} />);
        const first = screen.getByTestId('sudoku-cell-3');
        const given = screen.getByTestId('sudoku-cell-4');
        expect(first.style.boxShadow).toBe('');

        act(() => first.focus());
        expect(first.style.boxShadow).toContain('inset');
        expect(screen.getByTestId('sudoku-cell-0')).toHaveAttribute('data-highlighted', 'true');
        expect(screen.getByTestId('sudoku-cell-12')).toHaveAttribute('data-highlighted', 'true');
        expect(screen.getByTestId('sudoku-cell-10')).not.toHaveAttribute('data-highlighted');
        fireEvent.keyDown(first, { key: 'ArrowRight' });
        expect(given).toHaveFocus();
        expect(given.style.boxShadow).toContain('inset');
        expect(first.style.boxShadow).toBe('');

        act(() => given.blur());
        expect(given.style.boxShadow).toContain('inset');
    });

    it('submits the full grid once every blank is filled; givens are read-only', () => {
        const onSubmit = vi.fn(async () => undefined);
        render(<SudokuPuzzle puzzle={puzzle} solved={false} onSubmit={onSubmit} loading={false} />);

        const submit = screen.getByTestId('submit-btn') as HTMLButtonElement;
        expect(submit.disabled).toBe(true);
        expect((screen.getByTestId('sudoku-cell-4') as HTMLInputElement).readOnly).toBe(true);

        for (let i = 0; i < 81; i++) {
            if (GRID[i] === '0')
                fireEvent.keyDown(screen.getByTestId(`sudoku-cell-${i}`), { key: ANSWER[i] });
        }
        expect(submit.disabled).toBe(false);
        fireEvent.click(submit);
        expect(onSubmit).toHaveBeenCalledWith(ANSWER);
    });
});
