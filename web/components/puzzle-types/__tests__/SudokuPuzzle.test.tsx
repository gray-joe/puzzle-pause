import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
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
        expect(screen.getByTestId('sudoku-cell-0').style.background).not.toBe('transparent');
        expect(screen.getByTestId('sudoku-cell-12').style.background).not.toBe('transparent');
        expect(screen.getByTestId('sudoku-cell-10').style.background).toBe('transparent');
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
