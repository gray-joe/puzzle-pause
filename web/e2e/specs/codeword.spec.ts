import { test, expect, type Page } from '@playwright/test';
import { PuzzlePage } from '../pages/PuzzlePage';
import { ResultPage } from '../pages/ResultPage';
import { loginAs } from '../helpers/db';

test.describe.configure({ mode: 'serial' });

// Seed puzzle: CAT / A#O / BOW with codes 1 2 3 / 2 # 4 / 5 4 6; A (2) and O (4) are given.
const ARCHIVE_URL = '/archive/33';

async function typeAt(page: Page, cell: number, letter: string) {
    await page.getByTestId(`codeword-cell-${cell}`).click();
    await page.keyboard.press(letter);
}

async function fillGrid(page: Page, last = 'W', first = 'C') {
    await typeAt(page, 0, first);
    await typeAt(page, 2, 'T');
    await typeAt(page, 6, 'B');
    await typeAt(page, 8, last);
}

test('codeword renders grid, key and given letters', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'codeword-render@example.com');
    await page.goto(ARCHIVE_URL);

    await expect(puzzle.shell).toBeVisible();
    await expect(page.getByTestId('codeword-grid')).toBeVisible();
    await expect(page.getByTestId('codeword-cell-4')).toHaveCount(0); // black square
    await expect(page.getByTestId('codeword-cell-1')).toHaveValue('A');
    await expect(page.getByTestId('codeword-cell-1')).toHaveAttribute('readonly', '');
    await expect(page.getByTestId('codeword-cell-5')).toHaveValue('O');
    await expect(page.getByTestId('codeword-cell-0')).toHaveValue('');
    await expect(puzzle.submitBtn).toBeDisabled();
});

test('a letter fills every cell sharing its code, and moves between codes', async ({ page }) => {
    await loginAs(page, 'codeword-typing@example.com');
    await page.goto(ARCHIVE_URL);

    await typeAt(page, 0, 'C');
    await expect(page.getByTestId('codeword-key-1')).toContainText('C');
    await expect(page.getByTestId('codeword-unused')).toContainText('Unused letters: B D E');

    await typeAt(page, 2, 'C'); // C moves from code 1 to code 3
    await expect(page.getByTestId('codeword-cell-0')).toHaveValue('');
    await expect(page.getByTestId('codeword-cell-2')).toHaveValue('C');

    await page.keyboard.press('Backspace');
    await expect(page.getByTestId('codeword-cell-2')).toHaveValue('');
    await expect(page.getByTestId('codeword-unused')).toContainText('Unused letters: B C D E');

    await typeAt(page, 1, 'Z'); // given cells can't be edited
    await expect(page.getByTestId('codeword-cell-1')).toHaveValue('A');
    await typeAt(page, 0, 'A'); // a given letter can't be reused
    await expect(page.getByTestId('codeword-cell-0')).toHaveValue('');
});

test('wrong grid counts as a wrong guess', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'codeword-wrong@example.com');
    await page.goto(ARCHIVE_URL);

    await fillGrid(page, 'W', 'X'); // XAB isn't a word
    await expect(puzzle.submitBtn).toBeEnabled();
    await puzzle.submitBtn.click();
    await expect(page.getByTestId('puzzle-feedback')).toContainText('Wrong');
    for (const cell of [0, 3, 6]) {
        await expect(page.getByTestId(`codeword-cell-${cell}`)).toHaveAttribute(
            'aria-invalid',
            'true'
        );
    }
    await expect(page.getByTestId('codeword-cell-8')).toHaveAttribute('aria-invalid', 'false');
    await typeAt(page, 0, 'C');
    await expect(page.getByTestId('codeword-cell-6')).toHaveAttribute('aria-invalid', 'false');
});

test('hint can be revealed', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'codeword-hint@example.com');
    await page.goto(ARCHIVE_URL);

    await puzzle.revealHint();
    await expect(puzzle.hint).toContainText('first letter of CAT');
});

test('submitting the correct grid solves the puzzle', async ({ page }) => {
    const result = new ResultPage(page);

    await loginAs(page, 'codeword-solve@example.com');
    await page.goto(ARCHIVE_URL);

    await fillGrid(page);
    await page.getByTestId('submit-btn').click();

    await result.expectVisible();
    await expect(result.score).not.toHaveText('0');
    await expect(page.getByTestId('codeword-solution')).toHaveText('1C2A3T2A4O5B4O6W');
});

test('any grid of valid words solves it, not only the authored one', async ({ page }) => {
    const result = new ResultPage(page);

    await loginAs(page, 'codeword-alt@example.com');
    await page.goto(ARCHIVE_URL);

    await fillGrid(page, 'Y'); // TOY down instead of TOW
    await page.getByTestId('submit-btn').click();

    await result.expectVisible();
    await expect(page.getByTestId('codeword-solution')).toHaveText('1C2A3T2A4O5B4O6W');
});
