import { test, expect } from '@playwright/test';
import { loginAs } from '../helpers/db';

const words = ['CAT', 'DOG', 'HEN', 'COW', 'PIG', 'FOX', 'OWL', 'ANT'];
test('adds a word by tapping its first and last letters', async ({ page }) => {
    await page.goto('/archive/18');
    await page.getByRole('button', { name: 'Row 3 column 1: E' }).click();
    await expect(
        page.getByRole('status').filter({ hasText: 'Now tap the last letter.' })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Row 3 column 5: H' }).click();
    await expect(page.getByRole('textbox', { name: 'Found word 1' })).toHaveValue('EARTH');
    await expect(page.getByTestId('submit-btn')).toBeEnabled();
});

for (const account of [false, true]) {
    test(`eight-word ${account ? 'account' : 'guest'} puzzle stays compact and retains wrong/failed guesses`, async ({
        page,
    }) => {
        if (account) await loginAs(page, 'wordsearch-compact@example.com');
        await page.goto('/archive/37');
        const inputs = page.getByRole('textbox');
        await expect(inputs).toHaveCount(8);
        await expect(page.getByTestId('wordsearch-progress')).toHaveText('0 of 8 entered');
        const first = await inputs.nth(0).boundingBox();
        const second = await inputs.nth(1).boundingBox();
        expect(Math.abs(first!.y - second!.y)).toBeLessThan(2);
        expect(first!.height).toBeGreaterThanOrEqual(44);
        const grid = await page.getByTestId('puzzle-question').boundingBox();
        const submit = await page.getByTestId('submit-btn').boundingBox();
        expect(submit!.y + submit!.height - (grid!.y + grid!.height)).toBeLessThan(300);
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
        ).toBe(true);
        for (let i = 0; i < words.length; i++) await inputs.nth(i).fill(i === 7 ? 'BEE' : words[i]);
        await expect(page.getByTestId('wordsearch-progress')).toHaveText('8 of 8 entered');
        await page.getByTestId('submit-btn').click();
        await expect(page.getByTestId('puzzle-feedback')).toContainText('Wrong');
        await expect(inputs.nth(0)).toHaveValue('CAT');
        await expect(inputs.nth(7)).toHaveValue('BEE');
        await page.route('**/api/archive/37/attempt', (route) =>
            route.fulfill({
                status: 503,
                contentType: 'application/json',
                body: JSON.stringify({ detail: 'Temporarily offline' }),
            })
        );
        await page.getByTestId('submit-btn').click();
        await expect(page.getByTestId('puzzle-feedback')).toContainText('Temporarily offline');
        await expect(inputs.nth(7)).toHaveValue('BEE');
        await page.unroute('**/api/archive/37/attempt');
        await inputs.nth(7).fill('ANT');
        await page.getByTestId('submit-btn').click();
        await expect(page.getByTestId('result-panel')).toBeVisible();
        const cat = page.getByRole('button', { name: /CAT Row 1 column 1 to row 1 column 3/ });
        await expect(cat).toBeVisible();
        await cat.click();
        await expect(cat).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('[data-highlighted="true"]')).toHaveCount(3);
        await expect(page.getByTestId('result-answer')).toContainText(
            'CAT: Row 1 column 1 to row 1 column 3'
        );
        await cat.click();
        expect(await page.locator('[data-highlighted="true"]').count()).toBeGreaterThan(3);
    });
}

test('board and answers adapt to desktop and narrow large-text layouts', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/archive/37');
    const grid = await page.getByTestId('puzzle-question').boundingBox();
    const answers = await page.locator('.wordsearch-answers').boundingBox();
    expect(Math.abs(grid!.y - answers!.y)).toBeLessThan(2);
    expect(answers!.x).toBeGreaterThan(grid!.x);
    await page.setViewportSize({ width: 320, height: 727 });
    await page.addStyleTag({ content: 'body { font-size: 24px; }' });
    const input = await page.getByRole('textbox', { name: 'Found word 1' }).boundingBox();
    expect(input!.height).toBeGreaterThanOrEqual(44);
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
    await expect(page.getByTestId('submit-btn')).toBeVisible();
});

test('give-up reveals word locations and authenticated reload keeps the solution grid', async ({
    page,
}) => {
    await loginAs(page, 'wordsearch-giveup@example.com');
    await page.goto('/archive/37');
    await page.getByTestId('give-up-btn').click();
    await page.getByTestId('confirm-give-up-btn').click();
    await expect(page.getByTestId('result-score')).toHaveText('Gave up');
    await expect(page.getByRole('table', { name: 'Wordsearch grid' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('table', { name: 'Wordsearch grid' })).toBeVisible();
    await expect(page.getByRole('button', { name: /ANT Row/ })).toBeVisible();
});
