import { expect, test } from '@playwright/test';

test('defaults to dark and keeps the selected theme through navigation and a reload', async ({
    page,
}) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');

    const appearance = page.getByRole('switch', { name: 'Light mode' });
    const root = page.locator('html');
    const shell = page.locator('.sage-page');
    await expect(appearance).not.toBeChecked();
    await expect(root).toHaveCSS('color-scheme', 'dark');
    await expect(shell).toHaveCSS('background-color', 'rgb(23, 28, 27)');

    await appearance.press('Space');
    await expect(appearance).toBeChecked();
    await expect(root).toHaveCSS('color-scheme', 'light');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#eeefe8');
    await expect(shell).toHaveCSS('background-color', 'rgb(248, 248, 242)');
    await expect(shell).toHaveCSS('color', 'rgb(28, 43, 38)');

    await page.getByTestId('puzzle-nav-link').click();
    const answer = page.getByTestId('answer-input');
    await answer.fill('1');
    await expect(appearance).toBeChecked();
    await appearance.click();
    await expect(appearance).not.toBeChecked();
    await expect(answer).toHaveValue('1');
    await appearance.click();

    await page.reload();
    await expect(appearance).toBeChecked();
    await expect(root).toHaveAttribute('data-theme', 'light');
    await appearance.click();
    await page.reload();
    await expect(appearance).not.toBeChecked();
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0f172a');
});

test('applies saved light mode before hydration and syncs open tabs', async ({ page, context }) => {
    await page.goto('/');
    await page.getByRole('switch', { name: 'Light mode' }).click();

    const other = await context.newPage();
    await other.goto('/archive/25');
    const appearance = other.getByRole('switch', { name: 'Light mode' });
    await expect(appearance).toBeChecked();
    await expect(other.getByTestId('puzzle-question')).toHaveCSS('color', 'rgb(28, 43, 38)');
    await page.getByRole('switch', { name: 'Light mode' }).click();
    await expect(appearance).not.toBeChecked();
    await appearance.click();

    await other.route('**/_next/static/**/*.js', (route) => route.abort());
    await other.reload();
    await expect(other.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(other.locator('.sage-page')).toHaveCSS('background-color', 'rgb(248, 248, 242)');
});
