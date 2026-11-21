import { test, expect, type Page } from '@playwright/test';
import { PuzzlePage } from '../pages/PuzzlePage';
import { ResultPage } from '../pages/ResultPage';
import { loginAs } from '../helpers/db';

test.describe.configure({ mode: 'serial' });

// Seed puzzle (archive 32)
const ARCHIVE_URL = '/archive/32';
const GRID = '000010002005000600870000005340100026100000040000009008400000000087003090203400080';
const ANSWER = '634915872915872634872634915349158726158726349726349158491587263587263491263491587';

async function fillGrid(page: Page, wrongLast = false) {
    for (let i = 0; i < 81; i++) {
        if (GRID[i] !== '0') continue;
        const digit = wrongLast && i === 80 ? '1' : ANSWER[i];
        await page.getByTestId(`sudoku-cell-${i}`).click();
        await page.keyboard.press(digit);
    }
}

test('sudoku renders grid with read-only givens', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'sudoku-render@example.com');
    await page.goto(ARCHIVE_URL);

    await expect(puzzle.shell).toBeVisible();
    await expect(page.getByTestId('sudoku-grid')).toBeVisible();
    await expect(page.getByTestId('sudoku-cell-4')).toHaveValue('1');
    await expect(page.getByTestId('sudoku-cell-4')).toHaveAttribute('readonly', '');
    await expect(page.getByTestId('sudoku-cell-0')).toHaveValue('');
    await expect(puzzle.submitBtn).toBeDisabled();
});

test('typing, arrow keys and backspace edit blanks only', async ({ page }) => {
    await loginAs(page, 'sudoku-typing@example.com');
    await page.goto(ARCHIVE_URL);

    await page.getByTestId('sudoku-cell-0').click();
    await page.keyboard.press('6');
    await expect(page.getByTestId('sudoku-cell-0')).toHaveValue('6');
    await page.keyboard.press('x'); // ignored
    await expect(page.getByTestId('sudoku-cell-0')).toHaveValue('6');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('sudoku-cell-1')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Backspace');
    await expect(page.getByTestId('sudoku-cell-0')).toHaveValue('');

    await page.getByTestId('sudoku-cell-4').click(); // given
    await page.keyboard.press('9');
    await expect(page.getByTestId('sudoku-cell-4')).toHaveValue('1');
});

test('wrong grid counts as a wrong guess', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'sudoku-wrong@example.com');
    await page.goto(ARCHIVE_URL);

    await fillGrid(page, true);
    await expect(puzzle.submitBtn).toBeEnabled();
    await puzzle.submitBtn.click();
    await expect(page.getByTestId('puzzle-feedback')).toContainText('Wrong');
    await expect(page.getByTestId('sudoku-cell-80')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByTestId('sudoku-cell-0')).toHaveAttribute('aria-invalid', 'false');
    await page.getByTestId('sudoku-cell-80').click();
    await page.keyboard.press(ANSWER[80]);
    await expect(page.getByTestId('sudoku-cell-80')).toHaveAttribute('aria-invalid', 'false');
});

test('hint can be revealed', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'sudoku-hint@example.com');
    await page.goto(ARCHIVE_URL);

    await puzzle.revealHint();
    await expect(puzzle.hint).toContainText('Row 1 ends in 2');
});

test('submitting the correct grid solves the puzzle', async ({ page }) => {
    const result = new ResultPage(page);

    await loginAs(page, 'sudoku-solve@example.com');
    await page.goto(ARCHIVE_URL);

    await fillGrid(page);
    await page.getByTestId('submit-btn').click();

    await result.expectVisible();
    await expect(result.score).not.toHaveText('0');
    await expect(page.getByTestId('sudoku-solution')).toContainText('634915872');
});
