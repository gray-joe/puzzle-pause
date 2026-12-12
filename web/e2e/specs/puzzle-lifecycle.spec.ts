import { randomUUID } from 'crypto';
import { test, expect } from '@playwright/test';
import { loginAs, countUserCompletionEvents } from '../helpers/db';
import { PuzzlePage } from '../pages/PuzzlePage';
import { ResultPage } from '../pages/ResultPage';

for (const scenario of [
    { name: 'daily', url: '/puzzle', answer: '2', score: '85' },
    { name: 'archive', url: '/archive/1', answer: '45', score: '75' },
]) {
    test(`${scenario.name}: penalties and final score survive reload`, async ({ page }) => {
        await loginAs(page, `lifecycle-${randomUUID()}@example.com`);
        const puzzle = new PuzzlePage(page);
        const result = new ResultPage(page);
        await page.goto(scenario.url);
        await puzzle.submitAnswer('999');
        await puzzle.expectFeedback('Wrong. 1 incorrect guess');
        await puzzle.revealHint();
        await expect(puzzle.hint).toBeVisible();
        const hint = await puzzle.hint.textContent();
        await page.reload();
        await expect(puzzle.hint).toHaveText(hint!);
        await expect(puzzle.hintBtn).not.toBeVisible();
        await puzzle.submitAnswer(scenario.answer);
        await result.expectScoreValue(scenario.score);
        await expect(result.panel).toContainText('Wrong guesses: -5 pts');
        await expect(result.panel).toContainText('Hints: -10 pts');
        if (scenario.name === 'archive') {
            await expect(result.panel).toContainText('Archive puzzle: -10 pts');
        }
        await page.reload();
        await result.expectScoreValue(scenario.score);
        await expect(puzzle.submitBtn).not.toBeVisible();
        await expect(puzzle.answerInput).not.toBeVisible();
    });
}

test('multi-hint penalties survive reload and are charged once per clue', async ({ page }) => {
    await loginAs(page, `multi-hint-${randomUUID()}@example.com`);
    const puzzle = new PuzzlePage(page);
    await page.goto('/archive/25');
    await puzzle.revealHint();
    await expect(page.getByTestId('clue-1')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('clue-1')).toBeVisible();
    await puzzle.revealHint();
    await expect(page.getByTestId('clue-2')).toBeVisible();
    await expect(puzzle.hintBtn).not.toBeVisible();
    await puzzle.submitAnswer('Shakespeare');
    const result = new ResultPage(page);
    await result.expectScoreValue('70');
    await expect(result.panel).toContainText('Hints: -20 pts');
    await page.reload();
    await result.expectScoreValue('70');
});

test('guest give-up survives reload and navigation and cannot be resubmitted', async ({ page }) => {
    const puzzle = new PuzzlePage(page);
    const result = new ResultPage(page);
    await page.goto('/puzzle');
    await puzzle.giveUp();
    await result.expectScoreValue('Gave up');
    await page.reload();
    await result.expectScoreValue('Gave up');
    await page.goto('/archive');
    await page.goto('/puzzle');
    await result.expectScoreValue('Gave up');
    await expect(puzzle.submitBtn).not.toBeVisible();
    const today = await (await page.request.get('/api/puzzle/today')).json();
    const response = await page.request.post('/api/puzzle/attempt', {
        data: { puzzle_id: today.id, guess: '2' },
    });
    expect(response.ok()).toBeTruthy();
    expect(await response.json()).toMatchObject({ correct: false, gave_up: true, score: 0 });
});

test('failed submission can be retried and rapid taps create one completion', async ({ page }) => {
    const email = `retry-${randomUUID()}@example.com`;
    await loginAs(page, email);
    const puzzle = new PuzzlePage(page);
    const result = new ResultPage(page);
    await page.goto('/puzzle');
    const today = await (await page.request.get('/api/puzzle/today')).json();
    await page.route(
        '**/api/puzzle/attempt',
        (route) =>
            route.fulfill({
                status: 503,
                contentType: 'application/json',
                body: JSON.stringify({ detail: 'Temporarily unavailable' }),
            }),
        { times: 1 }
    );
    await puzzle.submitAnswer('2');
    await puzzle.expectFeedback('Temporarily unavailable');
    await expect(puzzle.answerInput).toBeEnabled();
    await puzzle.answerInput.fill('2');
    await expect(puzzle.submitBtn).toBeEnabled();
    expect(countUserCompletionEvents(today.id, email)).toBe(0);

    let requests = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
        release = resolve;
    });
    await page.route('**/api/puzzle/attempt', async (route) => {
        requests++;
        await gate;
        await route.continue();
    });
    try {
        await puzzle.submitAnswer('2');
        await expect.poll(() => requests).toBe(1);
        await expect(puzzle.submitBtn).toBeDisabled();
        const box = await puzzle.submitBtn.boundingBox();
        expect(box).not.toBeNull();
        await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);
        await page.touchscreen.tap(box!.x + box!.width / 2, box!.y + box!.height / 2);
    } finally {
        release();
    }
    await result.expectScoreValue('100');
    expect(requests).toBe(1);
    expect(countUserCompletionEvents(today.id, email)).toBe(1);
    await expect(result.panel).toContainText('Wrong guesses: 0 pts');
});

for (const action of ['hint', 'give-up'] as const) {
    test(`failed ${action} request leaves state unchanged and permits retry`, async ({ page }) => {
        await loginAs(page, `failure-${randomUUID()}@example.com`);
        const puzzle = new PuzzlePage(page);
        await page.goto('/puzzle');
        await page.route(
            `**/api/puzzle/${action}`,
            (route) =>
                route.fulfill({
                    status: 503,
                    contentType: 'application/json',
                    body: JSON.stringify({ detail: 'Please retry' }),
                }),
            { times: 1 }
        );
        const button = action === 'hint' ? puzzle.hintBtn : puzzle.giveUpBtn;
        await button.tap();
        if (action === 'give-up') await page.getByTestId('confirm-give-up-btn').tap();
        await puzzle.expectFeedback('Please retry');
        await expect(button).toBeEnabled();
        await expect(puzzle.hint).not.toBeVisible();
        await expect(puzzle.answerInput).toBeVisible();
        if (action === 'hint') {
            await button.tap();
            await expect(puzzle.hint).toBeVisible();
            await puzzle.submitAnswer('2');
            await new ResultPage(page).expectScoreValue('90');
        } else {
            await page.getByTestId('confirm-give-up-btn').tap();
            await new ResultPage(page).expectScoreValue('Gave up');
        }
    });
}
