import { test, expect, type Page } from '@playwright/test';
import { PuzzlePage } from '../pages/PuzzlePage';
import { ResultPage } from '../pages/ResultPage';
import { loginAs } from '../helpers/db';

test.describe.configure({ mode: 'serial' });

// Seed puzzle: givens 2 _ 4 / _ 1 _ / 3 _ 2; solution 2 3 4 / 5 1 6 / 3 2 2
const ARCHIVE_URL = '/archive/35';
const BLANKS: [number, string][] = [
    [1, '3'],
    [3, '5'],
    [5, '6'],
    [7, '2'],
];

async function fillBlanks(page: Page, last = '2') {
    for (const [cell, digit] of BLANKS) {
        await page.getByTestId(`number-square-cell-${cell}`).fill(cell === 7 ? last : digit);
    }
}

test('number square renders board with givens and totals', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'number-square-render@example.com');
    await page.goto(ARCHIVE_URL);

    await expect(puzzle.shell).toBeVisible();
    const grid = page.getByTestId('number-square-grid');
    await expect(grid).toBeVisible();
    await expect(page.getByTestId('number-square-given-0')).toHaveText('2');
    await expect(page.getByTestId('number-square-cell-0')).toHaveCount(0); // a given
    await expect(page.getByTestId('number-square-cell-1')).toHaveValue('');
    await expect(grid).toContainText('14');
    await expect(grid).toContainText('×');
    await expect(puzzle.submitBtn).toBeDisabled();
});

test('arrow keys skip the given cells', async ({ page }) => {
    await loginAs(page, 'number-square-arrows@example.com');
    await page.goto(ARCHIVE_URL);

    await page.getByTestId('number-square-cell-3').click();
    await page.keyboard.press('ArrowUp'); // cell 0 is a given; nothing editable above
    await expect(page.getByTestId('number-square-cell-3')).toBeFocused();
    await page.keyboard.press('ArrowRight'); // cell 4 is a given, so on to cell 5
    await expect(page.getByTestId('number-square-cell-5')).toBeFocused();
    await page.getByTestId('number-square-cell-1').click();
    await page.keyboard.press('ArrowDown'); // cell 4 is a given, so on to cell 7
    await expect(page.getByTestId('number-square-cell-7')).toBeFocused();
});

test('wrong numbers count as a wrong guess', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'number-square-wrong@example.com');
    await page.goto(ARCHIVE_URL);

    await fillBlanks(page, '9');
    await expect(puzzle.submitBtn).toBeEnabled();
    await puzzle.submitBtn.click();
    await expect(page.getByTestId('puzzle-feedback')).toContainText('Wrong');
});

test('hint can be revealed', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'number-square-hint@example.com');
    await page.goto(ARCHIVE_URL);

    await puzzle.revealHint();
    await expect(puzzle.hint).toContainText('2 + 3 × 4 = 14');
});

test('submitting the correct numbers solves the puzzle', async ({ page }) => {
    const result = new ResultPage(page);

    await loginAs(page, 'number-square-solve@example.com');
    await page.goto(ARCHIVE_URL);

    await fillBlanks(page);
    await page.getByTestId('submit-btn').click();

    await result.expectVisible();
    await expect(result.score).not.toHaveText('0');
    await expect(page.getByTestId('number-square-solution')).toContainText('14');
});
