import { test, expect } from '@playwright/test';
import { NavPage } from '../pages/NavPage';
import { PuzzlePage } from '../pages/PuzzlePage';
import { ResultPage } from '../pages/ResultPage';
import { ArchiveListPage } from '../pages/ArchiveListPage';

test('Puzzle page loads correctly for guest user', async ({ page }) => {
    const nav = new NavPage(page);
    const puzzle = new PuzzlePage(page);

    await nav.goto('/puzzle');

    await expect(nav.title).toBeVisible();
    await expect(nav.title).toContainText('Quick Maths');

    await nav.expectNavLink('puzzle', true);
    await nav.expectNavLink('archive');
    await nav.expectNoNavLink('leagues');
    await nav.expectNoNavLink('account');
    await nav.expectNoNavLink('admin');

    await expect(puzzle.shell).toBeVisible();

    await expect(page.locator('body')).toContainText('Solve within 10 mins for 100 pts');

    await puzzle.expectQuestion('1+1=?');

    await expect(puzzle.feedback).not.toBeVisible();
    await expect(puzzle.answerInput).toBeVisible();
    await expect(puzzle.submitBtn).toBeVisible();
    await expect(puzzle.hintBtn).toBeVisible();

    await expect(nav.loginLink).toBeVisible();
});

test('Guests can complete daily puzzle', async ({ page }) => {
    const puzzle = new PuzzlePage(page);
    const result = new ResultPage(page);

    await page.goto('/puzzle');

    await puzzle.submitAnswer('1');
    await puzzle.expectFeedback('Wrong. 1 incorrect guess');

    await puzzle.submitAnswer('3');
    await puzzle.expectFeedback('Wrong. 2 incorrect guess');

    await puzzle.submitAnswer('2');

    await result.expectVisible();
    await expect(puzzle.question).not.toBeVisible();
    await expect(puzzle.answerInput).not.toBeVisible();

    await result.expectAnswer('2');
    await expect(result.score).not.toHaveText('0');
    await result.expectGuestCTAs();

    await expect(page.locator('body')).not.toContainText('Solve within 10 mins for 100 pts');

    await result.mockClipboard();
    const shareText = await result.shareAndGetText();
    expect(shareText).toContain('I solved Quick Maths on Puzzle Pause');
    expect(shareText).toContain('puzzlepause.app');
});

for (const { path, answer, score } of [
    { path: '/puzzle', answer: '2', score: '100' },
    { path: '/archive/1', answer: '45', score: '90' },
]) {
    test(`guest calendar reopens the result for ${path}`, async ({ page }) => {
        const puzzle = new PuzzlePage(page);
        const result = new ResultPage(page);
        await page.goto(path);
        const date = (await page.getByTestId('puzzle-date').getAttribute('datetime'))!;
        const month = date.slice(0, 7);
        await page.goto(`/?month=${month}`);

        const targetDay = page.getByTestId('landing-calendar').locator(`a[href="${path}"]`);
        await expect(targetDay).toHaveAccessibleName(`${date}, not completed`);
        await targetDay.click();
        await puzzle.submitAnswer(answer);
        await result.expectScoreValue(score);

        await page.goBack();
        await expect(targetDay).toHaveAccessibleName(`${date}, completed`);
        await targetDay.click();

        await result.expectAnswer(answer);
        await result.expectScoreValue(score);
        await expect(puzzle.answerInput).not.toBeVisible();
    });
}

test('Guests can view and complete archived puzzles', async ({ page }) => {
    const nav = new NavPage(page);
    const puzzle = new PuzzlePage(page);
    const result = new ResultPage(page);
    const archiveList = new ArchiveListPage(page);

    await archiveList.goto();
    await nav.expectNavLink('archive', true);

    const firstPuzzle = archiveList.puzzleRows.first();
    await expect(firstPuzzle).toBeVisible();
    await archiveList.clickPuzzle(0);

    await expect(puzzle.shell).toBeVisible();
    await expect(puzzle.name).toBeVisible();
    await expect(puzzle.question).toBeVisible();

    await puzzle.submitAnswer('wrong');
    await puzzle.expectFeedback('Wrong. 1 incorrect guess');

    await archiveList.clickPuzzleById(1);
    await puzzle.expectName('Welcome to Puzzle Pause');
    await expect(puzzle.question).toBeVisible();
    await expect(result.explanation).not.toBeVisible();

    await puzzle.submitAnswer('45');

    await result.expectVisible();
    await expect(puzzle.question).not.toBeVisible();

    await result.expectAnswer('45');
    await expect(result.explanation).toContainText(
        'The 72 puzzles are shared by 8 solvers, so each solves 9 puzzles.'
    );
    await expect(result.score).toHaveText('90');
    await result.expectGuestCTAs();

    await expect(page.locator('body')).toContainText(
        'Archived puzzles score like the daily puzzle'
    );
});

test('Guest can reveal a hint on daily puzzle', async ({ page }) => {
    const puzzle = new PuzzlePage(page);

    await page.goto('/puzzle');

    await expect(puzzle.hintBtn).toBeVisible();
    await puzzle.revealHint();

    await expect(puzzle.hint).toBeVisible();
    await expect(puzzle.hint).toContainText('Count on your fingers');
    await expect(puzzle.hintBtn).not.toBeVisible();
});

test('Completed puzzle can jump to another uncompleted puzzle', async ({ page }) => {
    const puzzle = new PuzzlePage(page);
    const result = new ResultPage(page);

    await page.goto('/archive/1');
    await puzzle.submitAnswer('45');
    await result.expectVisible();

    await expect(result.anotherPuzzleBtn).toContainText('Play another puzzle');
    await expect(result.anotherPuzzleBtn).toHaveAccessibleName(
        /jump to a random, uncompleted puzzle/
    );
    await result.anotherPuzzleBtn.click();

    await page.waitForURL(/\/archive\/\d+$/);
    await expect(page).not.toHaveURL(/\/archive\/1$/);
    await expect(puzzle.shell).toBeVisible();
    await expect(result.panel).not.toBeVisible();
});
