import { describe, expect, it } from 'vitest';
import { countSudokuSolutions, generateSudoku } from '../sudoku';

const ANSWER = '634915872915872634872634915349158726158726349726349158491587263587263491263491587';
const GRID = '000010002005000600870000005340100026100000040000009008400000000087003090203400080';

describe('countSudokuSolutions', () => {
    it('recognizes unique, ambiguous and contradictory puzzles', () => {
        expect(countSudokuSolutions(GRID)).toBe(1);
        expect(countSudokuSolutions(ANSWER)).toBe(1);
        expect(countSudokuSolutions('0'.repeat(81))).toBe(2);
        expect(countSudokuSolutions('11' + '0'.repeat(79))).toBe(0);
        expect(countSudokuSolutions('1'.repeat(81))).toBe(0);
        expect(countSudokuSolutions('123')).toBe(0);
    });
});

describe('generateSudoku', () => {
    it.each([28, 36, 44])('generates valid unique puzzles targeting %i clues', (target) => {
        for (let run = 0; run < 5; run++) {
            const { grid, answer } = generateSudoku(target);
            expect(answer).toMatch(/^[1-9]{81}$/);
            expect(grid).toMatch(/^[0-9]{81}$/);
            expect(countSudokuSolutions(answer)).toBe(1);
            expect(countSudokuSolutions(grid)).toBe(1);
            expect([...grid].every((digit, i) => digit === '0' || digit === answer[i])).toBe(true);
            const clues = [...grid].filter((digit) => digit !== '0').length;
            expect(clues).toBeGreaterThanOrEqual(target);
            expect(clues).toBeLessThan(81);
        }
    });

    it('rejects unsupported clue targets', () => {
        for (const target of [0, 16, 82, 28.5, NaN]) {
            expect(() => generateSudoku(target)).toThrow();
        }
    });
});
