import { randomUUID } from 'crypto';
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { loginAs } from '../helpers/db';
import type { PuzzleProgress, ProgressEntries } from '../../lib/api';

// Copy only cookies, never localStorage: this is a separate device, not another tab.
const test = base.extend<{ newDevice: (source: Page) => Promise<Page> }>({
    newDevice: async ({ browser, baseURL }, runFixture) => {
        const contexts: BrowserContext[] = [];
        try {
            await runFixture(async (source) => {
                const { cookies } = await source.context().storageState();
                const context = await browser.newContext({
                    baseURL,
                    storageState: { cookies, origins: [] },
                });
                contexts.push(context);
                return context.newPage();
            });
        } finally {
            await Promise.all(contexts.map((context) => context.close()));
        }
    },
});

const puzzles = [
    { type: 'sudoku', id: 32, letter: '6', other: '4', firstKey: '0', given: 4, givenValue: '1' },
    { type: 'crossword', id: 31, letter: 'C', other: 'T', firstKey: '0' },
    { type: 'codeword', id: 33, letter: 'C', other: 'T', firstKey: '1', given: 1, givenValue: 'A' },
] as const;
type GridPuzzle = (typeof puzzles)[number];
const sudoku = puzzles[0];
const codeword = puzzles[2];
const url = (puzzle: GridPuzzle) => `/archive/${puzzle.id}`;
const progressUrl = (id: number) => `/api/puzzle/${id}/progress`;
const cell = (page: Page, puzzle: GridPuzzle, index = 0) =>
    page.getByTestId(`${puzzle.type}-cell-${index}`);
const status = (page: Page) => page.getByTestId('progress-status');

async function signedIn(page: Page, puzzle: GridPuzzle) {
    await loginAs(page, `progress-${randomUUID()}@example.com`);
    await page.goto(url(puzzle));
    await expect(cell(page, puzzle)).toBeEnabled();
    const response = await page.request.get('/api/auth/me');
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id as number;
}

async function getProgress(page: Page, id: number): Promise<PuzzleProgress> {
    const response = await page.request.get(progressUrl(id));
    expect(response.ok()).toBeTruthy();
    return response.json();
}

function getEntry(entries: ProgressEntries | null, key: string): string {
    return (entries as Record<string, string> | null)?.[key] ?? '';
}

async function localDraft(page: Page, id: number, user: number | 'guest' = 'guest') {
    return page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
        `puzzle-progress:v1:${user}:${id}`
    );
}

async function saved(page: Page, puzzle: GridPuzzle, value: string) {
    await expect(status(page)).toContainText('Progress saved to your account');
    const remote = await getProgress(page, puzzle.id);
    expect(getEntry(remote.entries, puzzle.firstKey)).toBe(value);
    return remote;
}

for (const puzzle of puzzles) {
    test(`${puzzle.type}: guest entries, deletions, hints and start time survive reload and navigation`, async ({
        page,
        newDevice,
    }) => {
        let accountWrites = 0;
        page.on('request', (request) => {
            if (request.method() === 'PUT' && request.url().endsWith(progressUrl(puzzle.id)))
                accountWrites++;
        });
        await page.goto(url(puzzle));
        await expect(cell(page, puzzle)).toBeEnabled();
        await cell(page, puzzle).fill(puzzle.letter);
        await expect(status(page)).toContainText('Progress saved on this device');
        const openedAt = (await localDraft(page, puzzle.id)).metadata.opened_at;
        await page.getByTestId('hint-btn').click();
        await expect(page.getByTestId('hint')).toBeVisible();
        const hint = await page.getByTestId('hint').textContent();
        await expect
            .poll(async () => (await localDraft(page, puzzle.id)).metadata.hint_used)
            .toBe(1);

        await page.reload();
        await expect(cell(page, puzzle)).toHaveValue(puzzle.letter);
        await expect(page.getByTestId('hint')).toHaveText(hint!);
        await expect(page.getByTestId('hint-btn')).toHaveCount(0);
        await page.goto('/archive');
        await page.goto(url(puzzle));
        await expect(cell(page, puzzle)).toHaveValue(puzzle.letter);
        expect((await localDraft(page, puzzle.id)).metadata.opened_at).toBe(openedAt);

        // Guests do not accidentally get cross-device/account persistence.
        const fresh = await newDevice(page);
        await fresh.goto(url(puzzle));
        await expect(cell(fresh, puzzle)).toHaveValue('');

        await cell(page, puzzle).fill('');
        await page.reload();
        await expect(cell(page, puzzle)).toHaveValue('');
        await expect(page.getByTestId('hint')).toHaveText(hint!);
        expect((await localDraft(page, puzzle.id)).metadata.opened_at).toBe(openedAt);
        expect(accountWrites).toBe(0);
    });

    test(`${puzzle.type}: account entries and deletions sync to a device without local storage`, async ({
        page,
        newDevice,
    }) => {
        await signedIn(page, puzzle);
        const initial = await getProgress(page, puzzle.id);
        await cell(page, puzzle).fill(puzzle.letter);
        await cell(page, puzzle, 2).fill(puzzle.other);
        await saved(page, puzzle, puzzle.letter);
        await page.getByTestId('hint-btn').click();
        await expect(page.getByTestId('hint')).toBeVisible();
        const hint = await page.getByTestId('hint').textContent();

        const other = await newDevice(page);
        expect((await other.context().storageState()).origins).toEqual([]);
        await other.goto(url(puzzle));
        await expect(cell(other, puzzle)).toHaveValue(puzzle.letter);
        await expect(cell(other, puzzle, 2)).toHaveValue(puzzle.other);
        await expect(page.getByTestId('hint-btn')).toHaveCount(0);
        await expect(other.getByTestId('hint')).toHaveText(hint!);
        await expect(other.getByTestId('hint-btn')).toHaveCount(0);
        if ('given' in puzzle) {
            await expect(cell(other, puzzle, puzzle.given)).toHaveValue(puzzle.givenValue);
            await expect(cell(other, puzzle, puzzle.given)).toHaveAttribute('readonly', '');
        }
        expect((await getProgress(other, puzzle.id)).opened_at).toBe(initial.opened_at);

        await cell(other, puzzle).fill('');
        await saved(other, puzzle, '');
        await page.reload();
        await expect(cell(page, puzzle)).toHaveValue('');
        await expect(cell(page, puzzle, 2)).toHaveValue(puzzle.other);
        expect((await getProgress(page, puzzle.id)).opened_at).toBe(initial.opened_at);
    });
}

test('offline account edits are saved locally and automatically sync on reconnect', async ({
    page,
    newDevice,
}) => {
    const userId = await signedIn(page, sudoku);
    try {
        await page.context().setOffline(true);
        await cell(page, sudoku).fill('6');
        await expect(status(page)).toContainText('Account sync unavailable');
        const draft = await localDraft(page, sudoku.id, userId);
        expect(draft.entries[0]).toBe('6');
        expect(draft.dirty).toBe(true);
    } finally {
        await page.context().setOffline(false);
    }
    await saved(page, sudoku, '6');
    await expect.poll(async () => (await localDraft(page, sudoku.id, userId)).dirty).toBe(false);
    const other = await newDevice(page);
    await other.goto(url(sudoku));
    await expect(cell(other, sudoku)).toHaveValue('6');
});

test('a failed save retains the local copy and Retry sync writes it to the real backend', async ({
    page,
    newDevice,
}) => {
    const userId = await signedIn(page, sudoku);
    await page.route(`**${progressUrl(sudoku.id)}`, (route) =>
        route.request().method() === 'PUT'
            ? route.fulfill({
                  status: 503,
                  contentType: 'application/json',
                  body: JSON.stringify({ detail: 'Unavailable' }),
              })
            : route.continue()
    );
    await cell(page, sudoku).fill('6');
    await expect(status(page)).toContainText('Account sync unavailable');
    expect((await localDraft(page, sudoku.id, userId)).dirty).toBe(true);
    expect((await getProgress(page, sudoku.id)).entries).toBeNull();

    await page.unroute(`**${progressUrl(sudoku.id)}`);
    await page.getByRole('button', { name: 'Retry sync' }).click();
    await saved(page, sudoku, '6');
    const other = await newDevice(page);
    await other.goto(url(sudoku));
    await expect(cell(other, sudoku)).toHaveValue('6');
});

test('Retry sync restores account progress after an initial load failure without overwriting it', async ({
    page,
    newDevice,
}) => {
    await signedIn(page, sudoku);
    await cell(page, sudoku).fill('6');
    const original = await saved(page, sudoku, '6');
    const other = await newDevice(page);
    await other.route(`**${progressUrl(sudoku.id)}`, (route) => route.abort('failed'), {
        times: 1,
    });
    await other.goto(url(sudoku));
    await expect(status(other)).toContainText('Account sync unavailable');
    await expect(cell(other, sudoku)).toHaveValue('');
    await other.getByRole('button', { name: 'Retry sync' }).click();
    await expect(cell(other, sudoku)).toHaveValue('6');
    expect((await getProgress(other, sudoku.id)).version).toBe(original.version);
});

for (const choice of ['account', 'device'] as const) {
    test(`concurrent devices do not overwrite each other until the player chooses ${choice} progress`, async ({
        page,
        newDevice,
    }) => {
        const userId = await signedIn(page, sudoku);
        const other = await newDevice(page);
        await other.goto(url(sudoku));
        await expect(cell(other, sudoku)).toBeEnabled();
        await cell(page, sudoku).fill('6');
        const before = await saved(page, sudoku, '6');

        await cell(other, sudoku).fill('9');
        await expect(other.getByTestId('progress-conflict')).toBeVisible();
        await expect(cell(other, sudoku)).toBeDisabled();
        expect(getEntry((await getProgress(other, sudoku.id)).entries, '0')).toBe('6');
        expect((await localDraft(other, sudoku.id, userId)).entries[0]).toBe('9');
        const button =
            choice === 'account' ? 'Use account progress' : 'Keep this device’s progress';
        await other.getByRole('button', { name: button }).click();
        await expect(other.getByTestId('progress-conflict')).toHaveCount(0);
        const expected = choice === 'account' ? '6' : '9';
        await expect(cell(other, sudoku)).toHaveValue(expected);
        if (choice === 'device') await saved(other, sudoku, expected);
        else expect((await getProgress(other, sudoku.id)).version).toBe(before.version);

        await page.reload();
        await expect(cell(page, sudoku)).toHaveValue(expected);
        await other.reload();
        await expect(cell(other, sudoku)).toHaveValue(expected);
    });
}

test('an unsynced local draft survives reload and prompts before replacing newer account progress', async ({
    page,
    newDevice,
}) => {
    const userId = await signedIn(page, sudoku);
    const other = await newDevice(page);
    await other.goto(url(sudoku));
    await expect(cell(other, sudoku)).toBeEnabled();
    await other.route(`**${progressUrl(sudoku.id)}`, (route) =>
        route.request().method() === 'PUT' ? route.abort('failed') : route.continue()
    );
    await cell(other, sudoku).fill('9');
    await expect(status(other)).toContainText('Account sync unavailable');
    await cell(page, sudoku).fill('6');
    await saved(page, sudoku, '6');
    await other.unroute(`**${progressUrl(sudoku.id)}`);

    await other.reload();
    await expect(other.getByTestId('progress-conflict')).toBeVisible();
    expect((await localDraft(other, sudoku.id, userId)).entries[0]).toBe('9');
    expect(getEntry((await getProgress(other, sudoku.id)).entries, '0')).toBe('6');
    await other.getByRole('button', { name: 'Keep this device’s progress' }).click();
    await saved(other, sudoku, '9');
});

for (const completion of ['solve', 'give up'] as const) {
    test(`${completion} clears drafts and prevents a stale device from resurrecting progress`, async ({
        page,
        newDevice,
    }) => {
        const userId = await signedIn(page, codeword);
        await cell(page, codeword).fill('C');
        const stale = await saved(page, codeword, 'C');
        const other = await newDevice(page);
        await other.goto(url(codeword));
        await expect(cell(other, codeword)).toHaveValue('C');
        if (completion === 'solve') {
            await cell(page, codeword, 2).fill('T');
            await cell(page, codeword, 6).fill('B');
            await cell(page, codeword, 8).fill('W');
            await page.getByTestId('submit-btn').click();
        } else {
            await page.getByTestId('give-up-btn').click();
            await page.getByTestId('confirm-give-up-btn').click();
        }
        await expect(page.getByTestId('result-panel')).toBeVisible();
        await expect.poll(() => localDraft(page, codeword.id, userId)).toBeNull();
        expect(await getProgress(page, codeword.id)).toMatchObject({
            completed: true,
            entries: null,
        });

        await cell(other, codeword).fill('X');
        await expect(other.getByRole('button', { name: 'Reload puzzle' })).toBeVisible();
        await expect(cell(other, codeword)).toBeDisabled();
        await expect(
            other.getByRole('button', { name: 'Keep this device’s progress' })
        ).toHaveCount(0);
        const rejected = await other.request.put(progressUrl(codeword.id), {
            data: { version: stale.version, question: stale.question, entries: stale.entries },
        });
        expect(rejected.status()).toBe(409);
        await other.getByRole('button', { name: 'Reload puzzle' }).click();
        await expect(other.getByTestId('result-panel')).toBeVisible();
        // The result can be server-rendered before the hydration cleanup runs.
        await expect.poll(() => localDraft(other, codeword.id, userId)).toBeNull();
        expect((await getProgress(other, codeword.id)).entries).toBeNull();
    });
}

test('switching accounts on a shared browser never imports the previous account’s local draft', async ({
    page,
}) => {
    await signedIn(page, sudoku);
    await cell(page, sudoku).fill('6');
    await saved(page, sudoku, '6');
    await signedIn(page, sudoku); // New unique account in the same browser/localStorage.
    await expect(cell(page, sudoku)).toHaveValue('');
    expect((await getProgress(page, sudoku.id)).entries).toBeNull();
    await page.context().clearCookies();
    await page.goto(url(sudoku));
    await expect(cell(page, sudoku)).toHaveValue('');
});

test('guest wrong-guess and hint penalties survive restoration and are charged on solving', async ({
    page,
}) => {
    await page.goto(url(codeword));
    await expect(cell(page, codeword)).toBeEnabled();
    for (const [index, letter] of [
        [0, 'X'],
        [2, 'T'],
        [6, 'B'],
        [8, 'W'],
    ] as const) {
        await cell(page, codeword, index).fill(letter);
    }
    await page.getByTestId('submit-btn').click();
    await expect(page.getByTestId('puzzle-feedback')).toContainText('Wrong. 1 incorrect guess');
    await page.getByTestId('hint-btn').click();
    await expect(page.getByTestId('hint')).toBeVisible();
    await expect
        .poll(async () => (await localDraft(page, codeword.id)).metadata)
        .toMatchObject({ incorrect_guesses: 1, hint_used: 1 });
    const openedAt = (await localDraft(page, codeword.id)).metadata.opened_at;
    await page.reload();
    await expect(cell(page, codeword)).toHaveValue('X');
    await expect(cell(page, codeword, 8)).toHaveValue('W');
    await expect(page.getByTestId('hint-btn')).toHaveCount(0);
    expect((await localDraft(page, codeword.id)).metadata.opened_at).toBe(openedAt);
    await cell(page, codeword).fill('C');
    const submission = page.waitForRequest(
        (request) =>
            request.method() === 'POST' &&
            request.url().endsWith(`/api/archive/${codeword.id}/attempt`)
    );
    await page.getByTestId('submit-btn').click();
    expect((await submission).postDataJSON()).toMatchObject({
        opened_at: openedAt,
        incorrect_guesses: 1,
        hints_used: 1,
    });
    // 100 base - 10 archive - 5 wrong guess - 10 hint. Guest results don't show a breakdown.
    await expect(page.getByTestId('result-score')).toHaveText('75');
    await expect.poll(() => localDraft(page, codeword.id)).toBeNull();
});

for (const invalid of ['corrupt JSON', 'different puzzle question', 'modified givens'] as const) {
    test(`guest restoration discards ${invalid} instead of corrupting the grid`, async ({
        page,
    }) => {
        await page.goto(url(sudoku));
        await expect(cell(page, sudoku)).toBeEnabled();
        await cell(page, sudoku).fill('6');
        // Corrupt storage in the new document, after the previous page's flush but
        // before React reads it. No API responses or grid props are mocked.
        await page.addInitScript(
            ({ invalid, key }) => {
                const draft = JSON.parse(localStorage.getItem(key)!);
                if (invalid === 'corrupt JSON') localStorage.setItem(key, '{broken');
                else {
                    if (invalid === 'different puzzle question') draft.question = 'An older puzzle';
                    else draft.entries[4] = '9';
                    localStorage.setItem(key, JSON.stringify(draft));
                }
            },
            { invalid, key: `puzzle-progress:v1:guest:${sudoku.id}` }
        );
        await page.reload();
        await expect(cell(page, sudoku)).toHaveValue('');
        await expect(cell(page, sudoku, 4)).toHaveValue('1');
        await expect(cell(page, sudoku, 4)).toHaveAttribute('readonly', '');
    });
}

test('blocked browser storage still permits account saves and cross-device recovery', async ({
    page,
    newDevice,
}) => {
    await page.addInitScript(() => {
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
            if (key.startsWith('puzzle-progress:'))
                throw new DOMException('Storage blocked', 'QuotaExceededError');
            return original.call(this, key, value);
        };
    });
    const userId = await signedIn(page, sudoku);
    await cell(page, sudoku).fill('6');
    await saved(page, sudoku, '6');
    expect(await localDraft(page, sudoku.id, userId)).toBeNull();
    const other = await newDevice(page);
    await other.goto(url(sudoku));
    await expect(cell(other, sudoku)).toHaveValue('6');
});
