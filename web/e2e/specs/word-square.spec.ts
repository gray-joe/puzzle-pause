import { test, expect, type Page } from '@playwright/test';
import { PuzzlePage } from '../pages/PuzzlePage';
import { ResultPage } from '../pages/ResultPage';
import { loginAs } from '../helpers/db';

test.describe.configure({ mode: 'serial' });

// Seed puzzle: THAT / HERE / AREA / TEAM
const ARCHIVE_URL = '/archive/34';

// Type each row; mirrored cells fill themselves, so only the upper triangle needs typing.
async function fillSquare(page: Page, last = 'M') {
    await page.getByTestId('word-square-cell-0').click();
    await page.keyboard.type('THAT');
    await page.getByTestId('word-square-cell-5').click();
    await page.keyboard.type('ERE');
    await page.getByTestId('word-square-cell-10').click();
    await page.keyboard.type('EA');
    await page.getByTestId('word-square-cell-15').click();
    await page.keyboard.type(last);
}

test('word square renders grid and clues', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'word-square-render@example.com');
    await page.goto(ARCHIVE_URL);

    await expect(puzzle.shell).toBeVisible();
    await expect(page.getByTestId('word-square-grid')).toBeVisible();
    await expect(page.getByTestId('word-square-clues')).toContainText('1. Not this');
    await expect(page.getByTestId('word-square-clues')).toContainText('4. Group playing together');
    await expect(puzzle.submitBtn).toBeDisabled();
});

test('typing a letter fills its mirrored cell and advances along the row', async ({ page }) => {
    await loginAs(page, 'word-square-typing@example.com');
    await page.goto(ARCHIVE_URL);

    await page.getByTestId('word-square-cell-0').click();
    await page.keyboard.type('THA');
    await expect(page.getByTestId('word-square-cell-1')).toHaveValue('H');
    await expect(page.getByTestId('word-square-cell-4')).toHaveValue('H'); // mirror of (0,1)
    await expect(page.getByTestId('word-square-cell-8')).toHaveValue('A'); // mirror of (0,2)
    await expect(page.getByTestId('word-square-cell-3')).toBeFocused();

    await page.getByTestId('word-square-cell-4').click();
    await page.keyboard.press('Backspace');
    await expect(page.getByTestId('word-square-cell-1')).toHaveValue('');
});

test('a square with an invalid word counts as a wrong guess', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'word-square-wrong@example.com');
    await page.goto(ARCHIVE_URL);

    await fillSquare(page, 'Q'); // TEAQ isn't a word
    await expect(puzzle.submitBtn).toBeEnabled();
    await puzzle.submitBtn.click();
    await expect(page.getByTestId('puzzle-feedback')).toContainText('Wrong');
});

test('hint can be revealed', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'word-square-hint@example.com');
    await page.goto(ARCHIVE_URL);

    await puzzle.revealHint();
    await expect(puzzle.hint).toContainText('THAT');
});

test('submitting the correct square solves the puzzle', async ({ page }) => {
    const result = new ResultPage(page);

    await loginAs(page, 'word-square-solve@example.com');
    await page.goto(ARCHIVE_URL);

    await fillSquare(page);
    await page.getByTestId('submit-btn').click();

    await result.expectVisible();
    await expect(result.score).not.toHaveText('0');
    await expect(page.getByTestId('word-square-solution')).toHaveText('THATHEREAREATEAM');
});

test('any square of valid words solves it, not only the authored one', async ({ page }) => {
    const result = new ResultPage(page);

    await loginAs(page, 'word-square-alt@example.com');
    await page.goto(ARCHIVE_URL);

    await fillSquare(page, 'R'); // TEAR instead of TEAM
    await page.getByTestId('submit-btn').click();

    await result.expectVisible();
});
