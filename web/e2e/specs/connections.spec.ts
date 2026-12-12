import { test, expect, type Page } from '@playwright/test';
import { PuzzlePage } from '../pages/PuzzlePage';
import { ResultPage } from '../pages/ResultPage';
import { loginAs } from '../helpers/db';

test.describe.configure({ mode: 'serial' });

async function stage(page: Page, items: string[]) {
    for (const name of items) await page.getByRole('button', { name, exact: true }).click();
    await page.getByRole('button', { name: 'Group selected' }).click();
}

test('stages and edits Connections groups before checking the full board', async ({ page }) => {
    const puzzle = new PuzzlePage(page);
    await loginAs(page, 'connections-user@example.com');
    await page.goto('/archive/20');

    await expect(puzzle.question).toContainText('3 categories of 3');
    await expect(puzzle.submitBtn).toBeDisabled();
    await stage(page, ['Apple', 'Banana', 'Carrot']);
    await page.getByRole('button', { name: 'Edit group 1' }).click();
    await expect(page.getByRole('button', { name: 'Apple' })).toHaveAttribute(
        'aria-pressed',
        'true'
    );
    await expect(page.getByText('0 / 3 groups')).toBeVisible();
    await page.getByRole('button', { name: 'Group selected' }).click();
    await stage(page, ['Cherry', 'Broccoli', 'Spinach']);
    await stage(page, ['Red', 'Blue', 'Green']);

    await puzzle.submitBtn.click();
    await puzzle.expectFeedback('Wrong');
    await expect(puzzle.submitBtn).toBeEnabled();
});

const boards = [
    {
        id: 20,
        groups: [
            ['Apple', 'Banana', 'Cherry'],
            ['Carrot', 'Broccoli', 'Spinach'],
            ['Red', 'Blue', 'Green'],
        ],
    },
    {
        id: 29,
        groups: [
            ['Salmon', 'Trout', 'Cod'],
            ['Oak', 'Pine', 'Elm'],
        ],
    },
    {
        id: 30,
        groups: [
            ['Red', 'Blue'],
            ['Circle', 'Square'],
            ['Cat', 'Dog'],
            ['One', 'Two'],
            ['North', 'South'],
        ],
    },
];

test('resets a completed board of staged groups while retaining hint and guess penalties', async ({
    page,
}) => {
    const puzzle = new PuzzlePage(page);
    const result = new ResultPage(page);
    await loginAs(page, 'connections-reset@example.com');
    await page.goto('/archive/20');

    const reset = page.getByRole('button', { name: 'Reset board' });
    await expect(reset).toBeDisabled();
    await puzzle.revealHint();
    await stage(page, ['Apple', 'Banana', 'Carrot']);
    await stage(page, ['Cherry', 'Broccoli', 'Spinach']);
    await stage(page, ['Red', 'Blue', 'Green']);
    await puzzle.submitBtn.click();
    await puzzle.expectFeedback('Wrong. 1 incorrect guess');

    await reset.press('Enter');
    await expect(page.getByRole('button', { name: 'Apple' })).toBeFocused();
    await expect(page.getByText('0 / 3 groups')).toBeVisible();
    await expect(page.getByText('0 / 3 selected')).toBeVisible();
    await expect(page.getByTestId('connections-hints')).toContainText('Fruits');
    await expect(puzzle.feedback).not.toBeVisible();
    await expect(puzzle.submitBtn).toBeDisabled();
    await expect(reset).toBeDisabled();

    for (const group of boards[0].groups) await stage(page, group);
    await puzzle.submitBtn.click();
    await result.expectScoreValue('75');
});

for (const { id, groups } of boards) {
    test('solves a Connections board with ' + groups.length + ' categories', async ({ page }) => {
        const result = new ResultPage(page);
        await loginAs(page, 'connections-user@example.com');
        await page.goto('/archive/' + id);
        await expect(page.getByText('0 / ' + groups.length + ' groups')).toBeVisible();
        for (const group of groups) await stage(page, group);
        await expect(
            page.getByText(groups.length + ' / ' + groups.length + ' groups')
        ).toBeVisible();
        await page.getByTestId('submit-btn').click();
        await result.expectVisible();
        await expect(result.score).not.toHaveText('0');
    });
}

test('previously revealed category names survive a page reload', async ({ page }) => {
    const puzzle = new PuzzlePage(page);
    const hints = page.getByTestId('connections-hints');
    await loginAs(page, 'connections-hint-user@example.com');
    await page.goto('/archive/30');

    await puzzle.hintBtn.click();
    await expect(hints).toContainText('Colors');
    await expect(hints).not.toContainText('Shapes');
    await puzzle.hintBtn.click();
    await expect(hints).toContainText('Shapes');

    await page.reload();
    await expect(hints).toContainText('Colors');
    await expect(hints).toContainText('Shapes');
});
