import { test, expect } from '@playwright/test';
import { loginAs } from '../helpers/db';

for (const account of [false, true]) {
    test(`Sudoku ${account ? 'account' : 'guest'} duplicate warnings update live and survive draft restoration`, async ({
        page,
    }) => {
        if (account) await loginAs(page, 'sudoku-live-conflicts@example.com');
        const attempts: string[] = [];
        page.on('request', (request) => {
            if (/\/attempt$/.test(request.url())) attempts.push(request.url());
        });
        await page.goto('/archive/32');
        const first = page.getByTestId('sudoku-cell-0');
        const given = page.getByTestId('sudoku-cell-19');
        await expect(first).toBeEditable();
        await first.click();
        await page.keyboard.press('7');
        await expect(first).toHaveValue('7');
        await expect(first).toHaveAttribute('aria-invalid', 'true');
        await expect(given).toHaveAttribute('aria-invalid', 'true');
        await expect(first).toHaveAccessibleDescription('Duplicate 7 in box 1.');
        await expect(given).toHaveAccessibleDescription('Duplicate 7 in box 1.');
        await expect(given).toHaveAttribute('readonly', '');
        await expect(page.getByTestId('sudoku-cell-1')).toHaveAttribute('aria-invalid', 'false');
        await page.keyboard.press('ArrowRight');
        await expect(page.getByTestId('sudoku-cell-1')).toBeFocused();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Backspace');
        await expect(first).toHaveAttribute('aria-invalid', 'false');
        await expect(given).toHaveAttribute('aria-invalid', 'false');
        await expect(page.getByTestId('sudoku-conflicts')).toHaveText('No duplicate digits.');
        await page.keyboard.press('7');
        await expect(page.getByTestId('progress-status')).toContainText(
            account ? 'Progress saved to your account' : 'Progress saved on this device'
        );
        const metadata = await page.evaluate(() => {
            const key = Object.keys(localStorage).find(
                (key) => key.startsWith('puzzle-progress:v1:') && key.endsWith(':32')
            )!;
            return JSON.parse(localStorage.getItem(key)!).metadata;
        });
        expect(metadata.incorrect_guesses).toBe(0);
        expect(metadata.hint_used).toBe(0);
        await page.reload();
        await expect(first).toHaveValue('7');
        await expect(first).toHaveAttribute('aria-invalid', 'true');
        await expect(given).toHaveAttribute('aria-invalid', 'true');
        await first.click();
        await page.keyboard.press('6');
        await expect(first).toHaveAttribute('aria-invalid', 'false');
        await expect(given).toHaveAttribute('aria-invalid', 'false');
        await page.keyboard.press('9'); // wrong for this fixture, but no visible duplicate
        await expect(first).toHaveAttribute('aria-invalid', 'false');
        expect(attempts).toEqual([]);
    });
}
