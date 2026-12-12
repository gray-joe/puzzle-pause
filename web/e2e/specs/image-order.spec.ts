import { test, expect } from '@playwright/test';
import { PuzzlePage } from '../pages/PuzzlePage';
import { ResultPage } from '../pages/ResultPage';
import { loginAs } from '../helpers/db';
import { randomUUID } from 'crypto';

test.describe.configure({ mode: 'serial' });

test('image-order puzzle renders with prompt, images, and submit button', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'image-order-user@example.com');
    await page.goto('/archive/23');

    await expect(puzzle.shell).toBeVisible();
    await expect(puzzle.question).toContainText('correct order');

    await expect(page.locator('img[alt^="Puzzle image"]')).toHaveCount(2);
    await expect(puzzle.submitBtn).toBeVisible();
    await expect(puzzle.submitBtn).toBeEnabled();
});

test('hint can be revealed', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await loginAs(page, 'image-order-user@example.com');
    await page.goto('/archive/23');

    await expect(puzzle.hintBtn).toBeVisible();
    await puzzle.revealHint();

    await expect(puzzle.hint).toBeVisible();
    await expect(puzzle.hint).toContainText('first one');
    await expect(puzzle.hintBtn).not.toBeVisible();
});

test('images can be reordered, rejected, and corrected', async ({ page }) => {
    await loginAs(page, `image-order-${randomUUID()}@example.com`);
    await page.goto('/archive/23');
    const images = page.locator('img[alt^="Puzzle image"]');
    const original = await images.evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
    const moveFirstRight = async () => {
        await images.first().scrollIntoViewIfNeeded();
        const from = await images.first().boundingBox();
        const to = await images.last().boundingBox();
        expect(from).not.toBeNull();
        expect(to).not.toBeNull();
        await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
        await page.mouse.down();
        await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 12 });
        await page.mouse.up();
        // dnd-kit suppresses clicks for 50ms after dropping, including keyboard-generated clicks.
        await page.waitForTimeout(100);
    };
    await moveFirstRight();
    await expect
        .poll(() => images.evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src'))))
        .toEqual([...original].reverse());
    const puzzle = new PuzzlePage(page);
    // Use the keyboard after dragging: dnd-kit temporarily suppresses click events on drop.
    await puzzle.submitBtn.press('Enter');
    await puzzle.expectFeedback('Wrong. 1 incorrect guess');
    await page.getByRole('button', { name: 'Move image 1 later' }).click();
    await expect
        .poll(() => images.evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src'))))
        .toEqual(original);
    await puzzle.submitBtn.press('Enter');
    await new ResultPage(page).expectScoreValue('85');
});

test('submitting the default order solves the puzzle', async ({ page }) => {
    const result = new ResultPage(page);

    await loginAs(page, 'image-order-user@example.com');
    await page.goto('/archive/23');

    await page.getByTestId('submit-btn').click();

    await result.expectVisible();
    await expect(result.score).not.toHaveText('0');
});
