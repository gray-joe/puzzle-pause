import { test, expect } from '@playwright/test';
import { PuzzlePage } from '../pages/PuzzlePage';
import { ResultPage } from '../pages/ResultPage';
import { loginAs } from '../helpers/db';

test.describe.configure({ mode: 'serial' });

// Seed puzzle: a drawn house; answer "house|a house|home"
const ARCHIVE_URL = '/archive/36';

test('canvas renders the drawn scene', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'canvas-render@example.com');
    await page.goto(ARCHIVE_URL);

    await expect(puzzle.shell).toBeVisible();
    const scene = page.getByTestId('canvas-scene').locator('svg');
    await expect(scene).toBeVisible();
    await expect(scene).toHaveAttribute('aria-label', 'A drawing of a building');
    await expect(scene.locator('rect')).toHaveCount(2);
    await expect(scene.locator('ellipse')).toHaveCount(1);
    await expect(scene.locator('polyline')).toHaveCount(1);
    await expect(scene.locator('text')).toHaveText('Home sweet ...');
});

test('wrong answer shows feedback', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'canvas-wrong@example.com');
    await page.goto(ARCHIVE_URL);

    await puzzle.submitAnswer('castle');
    await expect(page.getByTestId('puzzle-feedback')).toContainText('Wrong');
});

test('hint can be revealed', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'canvas-hint@example.com');
    await page.goto(ARCHIVE_URL);

    await puzzle.revealHint();
    await expect(puzzle.hint).toContainText('Where you live');
});

test('correct answer solves the puzzle', async ({ page }) => {
    const puzzle = new PuzzlePage(page);
    const result = new ResultPage(page);

    await loginAs(page, 'canvas-solve@example.com');
    await page.goto(ARCHIVE_URL);

    await puzzle.submitAnswer('House');
    await result.expectVisible();
    await expect(result.score).not.toHaveText('0');
});

test('an alternative answer is accepted', async ({ page }) => {
    const puzzle = new PuzzlePage(page);
    const result = new ResultPage(page);

    await loginAs(page, 'canvas-alt@example.com');
    await page.goto(ARCHIVE_URL);

    await puzzle.submitAnswer('a house');
    await result.expectVisible();
});
