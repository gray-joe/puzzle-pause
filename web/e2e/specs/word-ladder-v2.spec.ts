import { expect, test } from '@playwright/test';
import { loginAs } from '../helpers/db';
import { PuzzlePage } from '../pages/PuzzlePage';
import { ResultPage } from '../pages/ResultPage';

test.describe.configure({ mode: 'serial' });

test('word ladder v2 adds rows and waits for submission', async ({ page }) => {
    await loginAs(page, 'ladder-v2-user@example.com');
    await page.goto('/archive/28');

    const question = page.getByTestId('puzzle-question');
    await expect(question.getByText('C', { exact: true })).toBeVisible();
    await expect(question.getByText('W', { exact: true })).toBeVisible();
    await expect(page.getByTestId('ladder-v2-input')).toHaveCount(1);

    await page.getByTestId('add-ladder-row').click();
    await expect(page.getByTestId('ladder-v2-input')).toHaveCount(2);
    await expect(page.getByTestId('ladder-v2-input').nth(1)).toBeFocused();
    await expect(page.getByTestId('add-ladder-row').first()).toHaveText('Add word');
    await expect(page.getByTestId('submit-btn')).toBeDisabled();

    await page.getByTestId('remove-ladder-row').first().click();
    await expect(page.getByTestId('ladder-v2-input')).toHaveCount(1);
});

test('realtime hints highlight letters matching the final word as you type', async ({ page }) => {
    await loginAs(page, 'ladder-v2-user@example.com');
    await page.goto('/archive/28');

    await page.getByTestId('ladder-v2-input').fill('ward');
    await expect(
        page.getByTestId('ladder-v2-letters-0').locator('[data-hint="green"]')
    ).toHaveCount(3);

    await expect(page.getByTestId('submit-btn')).toBeDisabled();
    await expect(page.getByTestId('ladder-v2-input')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByTestId('ladder-v2-hint-0')).toBeVisible();
});

test('dictionary-valid path solves the puzzle', async ({ page }) => {
    const puzzle = new PuzzlePage(page);
    const result = new ResultPage(page);

    await loginAs(page, 'ladder-v2-user@example.com');
    await page.goto('/archive/28');

    await page.getByTestId('ladder-v2-input').fill('cord');
    await page.getByTestId('add-ladder-row').click();
    await page.getByTestId('ladder-v2-input').nth(1).fill('card');
    await page.getByTestId('add-ladder-row').nth(1).click();
    await page.getByTestId('ladder-v2-input').nth(2).fill('ward');
    await puzzle.submitBtn.click();

    await result.expectVisible();
    await expect(result.score).not.toHaveText('0');
    await expect(result.panel).toContainText('Example shortest route:');
    await expect(page.getByTestId('result-your-answer')).toHaveText(
        'Your answer: cord, card, ward'
    );
});

test('guest final-link warnings prevent attempts and preserve an alternative route', async ({
    page,
}) => {
    const attempts: string[] = [];
    page.on('request', (request) => {
        if (/\/attempt$/.test(request.url())) attempts.push(request.url());
    });
    await page.goto('/archive/28');
    await page.getByTestId('ladder-v2-input').fill('cord');
    await expect(page.getByTestId('submit-btn')).toBeDisabled();
    await expect(page.getByTestId('ladder-v2-input')).toHaveAccessibleDescription(
        'Last word must change exactly one letter to WARM.'
    );
    expect(attempts).toHaveLength(0);
    await page.getByTestId('ladder-v2-input').press('Enter');
    await expect(page.getByTestId('ladder-v2-input').nth(1)).toBeFocused();
    await page.getByTestId('ladder-v2-input').nth(1).fill('word');
    await page.getByTestId('add-ladder-row').nth(1).click();
    await page.getByTestId('ladder-v2-input').nth(2).fill('ward');
    await expect(page.getByTestId('submit-btn')).toBeEnabled();
    await page.getByTestId('submit-btn').click();
    await expect(page.getByTestId('result-score')).toHaveText('90');
    await expect(page.getByTestId('result-your-answer')).toHaveText(
        'Your answer: cord, word, ward'
    );
    const explanation = page.getByText(
        'Community snapshot at load (may not include your latest solve).'
    );
    await expect(explanation).not.toBeVisible();
    await page.getByText('About these stats', { exact: true }).tap();
    await expect(explanation).toBeVisible();
    const score = await page.getByTestId('result-score').boundingBox();
    const routes = await page.getByTestId('result-answer').boundingBox();
    expect(score!.y).toBeLessThan(routes!.y);
    expect(attempts).toHaveLength(1);
});

test('letter columns align with endpoints despite add/remove controls on desktop and mobile', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/archive/28');
    await page.getByTestId('add-ladder-row').click();
    for (const width of [1280, 320]) {
        await page.setViewportSize({ width, height: 900 });
        const positions = [];
        for (const id of [
            'ladder-v2-start',
            'ladder-v2-letters-0',
            'ladder-v2-letters-1',
            'ladder-v2-end',
        ]) {
            positions.push(
                (await page.getByTestId(id).locator('.ladder-grid-box').first().boundingBox())!.x
            );
        }
        expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
            true
        );
    }
});

let scoreWithoutFinalWord: string | null = null;

test('fresh path without the final word scores the same as with it', async ({ page }) => {
    const puzzle = new PuzzlePage(page);
    const result = new ResultPage(page);

    await loginAs(page, 'ladder-v2-no-trailing@example.com');
    await page.goto('/archive/28');

    await page.getByTestId('ladder-v2-input').fill('cord');
    await page.getByTestId('add-ladder-row').click();
    await page.getByTestId('ladder-v2-input').nth(1).fill('card');
    await page.getByTestId('add-ladder-row').nth(1).click();
    await page.getByTestId('ladder-v2-input').nth(2).fill('ward');
    await puzzle.submitBtn.click();

    await result.expectVisible();
    await expect(result.score).not.toHaveText('0');
    scoreWithoutFinalWord = await result.score.textContent();
});

test('redundantly repeating the final word as the last row still solves the puzzle', async ({
    page,
}) => {
    const puzzle = new PuzzlePage(page);
    const result = new ResultPage(page);

    await loginAs(page, 'ladder-v2-trailing@example.com');
    await page.goto('/archive/28');

    await page.getByTestId('ladder-v2-input').fill('cord');
    await page.getByTestId('add-ladder-row').click();
    await page.getByTestId('ladder-v2-input').nth(1).fill('card');
    await page.getByTestId('add-ladder-row').nth(1).click();
    await page.getByTestId('ladder-v2-input').nth(2).fill('ward');
    await page.getByTestId('add-ladder-row').nth(2).click();
    await page.getByTestId('ladder-v2-input').nth(3).fill('warm');
    await puzzle.submitBtn.click();

    await result.expectVisible();
    await expect(result.score).not.toHaveText('0');
    expect(await result.score.textContent()).toEqual(scoreWithoutFinalWord);
});
