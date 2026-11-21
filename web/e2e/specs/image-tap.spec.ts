import { test, expect } from '@playwright/test';
import { PuzzlePage } from '../pages/PuzzlePage';
import { loginAs } from '../helpers/db';
import { randomUUID } from 'crypto';
import { ResultPage } from '../pages/ResultPage';

test.describe.configure({ mode: 'serial' });

test('image-tap puzzle renders with prompt and image', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'image-tap-user@example.com');
    await page.goto('/archive/22');

    await expect(puzzle.shell).toBeVisible();
    await expect(puzzle.question).toContainText('Click somewhere on the image');

    await expect(page.locator('img[alt="puzzle image"]')).toBeVisible();
    await expect(puzzle.submitBtn).toBeVisible();
});

test('submit button is disabled until the image is tapped', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'image-tap-user@example.com');
    await page.goto('/archive/22');

    await expect(puzzle.submitBtn).toBeDisabled();
});

test('tapping the image shows a position indicator and enables submit', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'image-tap-user@example.com');
    await page.goto('/archive/22');

    await page.locator('img[alt="puzzle image"]').click();

    await expect(page.locator('body')).toContainText('Tapped:');
    await expect(puzzle.submitBtn).toBeEnabled();
});

test('submitting a tap shows wrong feedback', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'image-tap-user@example.com');
    await page.goto('/archive/22');

    await page.locator('img[alt="puzzle image"]').click({ position: { x: 20, y: 20 } });
    await puzzle.submitBtn.click();

    await puzzle.expectFeedback('Wrong');
    await expect(puzzle.submitBtn).toBeVisible();
});

test('a touch at the target solves the puzzle at mobile image scale', async ({ page }) => {
    // An even-sized mobile viewport makes the exact normalized center representable in pixels.
    await page.setViewportSize({ width: 400, height: 800 });
    await loginAs(page, `image-touch-${randomUUID()}@example.com`);
    await page.goto('/archive/22');
    const image = page.locator('img[alt="puzzle image"]');
    await expect(image).toBeVisible();
    await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
    await image.scrollIntoViewIfNeeded();
    const box = await image.locator('..').boundingBox();
    expect(box).not.toBeNull();
    // Image-tap currently uses exact normalized coordinates, not a tolerance radius.
    await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect(page.locator('body')).toContainText('Tapped:');
    await page.getByTestId('submit-btn').tap();
    await new ResultPage(page).expectScoreValue('90');
    await expect(page.getByTestId('submit-btn')).not.toBeVisible();
});

test('hint can be revealed', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'image-tap-user@example.com');
    await page.goto('/archive/22');

    await expect(puzzle.hintBtn).toBeVisible();
    await puzzle.revealHint();

    await expect(puzzle.hint).toBeVisible();
    await expect(puzzle.hint).toContainText('center');
    await expect(puzzle.hintBtn).not.toBeVisible();
});
