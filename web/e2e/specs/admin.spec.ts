import { test, expect, type Page } from '@playwright/test';
import {
    countCompletionEventsForPuzzle,
    createPuzzleWithCompletionEvent,
    loginAs,
} from '../helpers/db';
import { PuzzlePage } from '../pages/PuzzlePage';

const ADMIN_EMAIL = 'admin@example.com';
const PREVIEW_PUZZLE_NAME = 'Quick Maths';

const ADMIN_ATTEMPTS_COLUMNS = [
    'ID',
    'User',
    'Puzzle',
    'Type',
    'Opened',
    'Completed',
    'Solved',
    'Score',
    'Wrong',
    'Hint',
];

const ADMIN_COMPLETION_EVENTS_COLUMNS = [
    'ID',
    'Completed',
    'Source',
    'Puzzle',
    'User',
    'Guest Session',
    'Wrong Guesses',
    'Time to Complete',
];

async function expectTableColumnsAccessible(page: Page, columnHeaders: string[]) {
    const container = page.locator('.admin-wide-table');
    await expect(container).toBeVisible();

    const table = container.locator('table');
    for (const header of columnHeaders) {
        const column = table.getByRole('columnheader', { name: header, exact: true });
        await column.scrollIntoViewIfNeeded();
        await expect(column).toBeInViewport();
    }

    // Wide tables scroll inside their container, not the entire mobile page.
    await expect(container).toHaveCSS('overflow-x', 'auto');
    await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
        .toBe(true);
}

async function startNewAdminPuzzle(page: Page, date: string, type: string, name: string) {
    await page.goto('/admin/puzzles/new');
    await page.locator('input[type=date]').fill(date);
    await page.locator('form select').first().selectOption(type);
    await page.locator("input[placeholder='Puzzle display name']").fill(name);
}

async function saveAndExpectPuzzle(page: Page, name: string, date: string) {
    await page.locator('button[type=submit]').click();
    await page.waitForURL('/admin/puzzles');
    await expect(page.locator('tbody tr', { hasText: name })).toContainText(date);
}

test.describe('Admin dashboard', () => {
    test.describe.configure({ mode: 'serial' });
    test('Non-admin user is redirected away from /admin', async ({ page }) => {
        await loginAs(page, 'nonadmin@example.com');
        await page.goto('/admin');
        await expect(page).toHaveURL('/');
    });

    test('Non-admin user is redirected away from /admin/puzzles', async ({ page }) => {
        await loginAs(page, 'bob@example.com');
        await page.goto('/admin/puzzles');
        await expect(page).toHaveURL('/');
    });

    test('Unauthenticated user is redirected away from /admin', async ({ page }) => {
        await page.goto('/admin');
        await expect(page).toHaveURL('/login');
    });

    test('Admin user can see the dashboard with stats', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin');

        await expect(page.locator('text=Admin — Dashboard')).toBeVisible();
        await expect(page.getByTestId('title')).toContainText('Admin');

        await expect(page.locator("td:text-is('Puzzles')")).toBeVisible();
        await expect(page.locator("td:text-is('Players')")).toBeVisible();
        await expect(page.locator("td:text-is('Attempts')")).toBeVisible();
        await expect(page.locator("td:text-is('Completion events')")).toBeVisible();
        await expect(page.locator("td:text-is('Guest completion events')")).toBeVisible();
        await expect(page.locator("td:text-is('Auth completion events')")).toBeVisible();

        const rows = page.locator('tbody tr');
        await expect(rows).toHaveCount(6);

        for (const label of ['Puzzles', 'Players', 'Attempts']) {
            const row = page.locator('tbody tr', { hasText: label });
            const text = await row.locator('td').nth(1).textContent();
            expect(Number(text)).toBeGreaterThan(0);
        }

        for (const label of [
            'Completion events',
            'Guest completion events',
            'Auth completion events',
        ]) {
            const row = page.locator('tbody tr', { hasText: label });
            const text = await row.locator('td').nth(1).textContent();
            expect(Number(text)).toBeGreaterThan(0);
        }
    });

    test('Admin nav shows Dashboard and Puzzles links on admin pages', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin');

        await expect(page.getByTestId('admin-dashboard-nav-link')).toBeVisible();
        await expect(page.getByTestId('admin-puzzles-nav-link')).toBeVisible();
        await expect(page.getByTestId('admin-completion-events-nav-link')).toBeVisible();
    });

    test('Admin nav links navigate correctly', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin');

        await page.getByTestId('admin-puzzles-nav-link').click();
        await expect(page).toHaveURL(/\/admin\/puzzles/);
        await expect(page.locator('text=Admin — Puzzles')).toBeVisible();

        await page.getByTestId('admin-dashboard-nav-link').click();
        await expect(page).toHaveURL(/\/admin$/);
        await expect(page.locator('text=Admin — Dashboard')).toBeVisible();

        await page.getByTestId('admin-completion-events-nav-link').click();
        await expect(page).toHaveURL(/\/admin\/completion-events/);
        await expect(page.locator('text=Admin — Completion Events')).toBeVisible();
    });

    test('Admin sees single admin link on non-admin pages', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/puzzle');

        await expect(page.getByTestId('admin-nav-link')).toBeVisible();
        await expect(page.getByTestId('admin-dashboard-nav-link')).not.toBeVisible();
        await expect(page.getByTestId('admin-puzzles-nav-link')).not.toBeVisible();
    });

    test('Admin pages only show admin nav links, not normal links', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin');

        await expect(page.getByTestId('admin-dashboard-nav-link')).toBeVisible();
        await expect(page.getByTestId('admin-puzzles-nav-link')).toBeVisible();

        await expect(page.getByTestId('puzzle-nav-link')).not.toBeVisible();
        await expect(page.getByTestId('puzzle-nav-link-active')).not.toBeVisible();
        await expect(page.getByTestId('archive-nav-link')).not.toBeVisible();
        await expect(page.getByTestId('account-nav-link')).not.toBeVisible();
        await expect(page.getByTestId('leagues-nav-link')).not.toBeVisible();
    });
});

test.describe('Admin attempts', () => {
    test('Admin attempts table keeps all columns accessible with horizontal scrolling', async ({
        page,
    }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/attempts');

        await expect(page.locator('text=Admin — Attempts')).toBeVisible();
        expect(await page.locator('tbody tr').count()).toBeGreaterThan(0);

        await expectTableColumnsAccessible(page, ADMIN_ATTEMPTS_COLUMNS);
        await expect(
            page.locator('.admin-wide-table tbody tr').first().getByRole('link', { name: 'edit' })
        ).toBeVisible();
    });
});

test.describe('Admin completion events', () => {
    test('Admin completion events table keeps all columns accessible with horizontal scrolling', async ({
        page,
    }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/completion-events');

        await expect(page.locator('text=Admin — Completion Events')).toBeVisible();
        expect(await page.locator('tbody tr').count()).toBeGreaterThan(0);

        await expectTableColumnsAccessible(page, ADMIN_COMPLETION_EVENTS_COLUMNS);
    });

    test('Admin can see seeded completion events', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/completion-events');

        await expect(page.locator('text=Admin — Completion Events')).toBeVisible();
        expect(await page.locator('tbody tr').count()).toBeGreaterThanOrEqual(5);
        await expect(page.locator('text=dev-guest-today')).toBeVisible();
        await expect(page.locator('text=dev-guest-simple-addition')).toBeVisible();
        await expect(page.getByRole('cell', { name: 'Bob' }).first()).toBeVisible();
    });

    test('Admin can filter seeded guest daily math completion events', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/completion-events');
        const filters = page.getByRole('form', { name: 'Filter completion events' });
        await filters.getByLabel('Actor').selectOption('guest');
        await filters.getByLabel('Source').selectOption('daily');
        await filters.getByLabel('Puzzle type').fill('math');
        await filters.getByRole('button', { name: 'Apply filters' }).click();

        const row = page.locator('tbody tr', { hasText: 'dev-guest-simple-addition' });
        await expect(row).toBeVisible();
        await expect(row).toContainText('daily');
        await expect(row).toContainText('Simple addition?');
        await expect(row).toContainText('guest');
    });
});

test.describe('Admin puzzle preview', () => {
    test.describe.configure({ mode: 'serial' });

    test('Puzzle list has preview links', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles');

        const previewRow = page.locator('tbody tr', { hasText: PREVIEW_PUZZLE_NAME });
        const previewLink = previewRow.locator('a', { hasText: 'preview' });
        await expect(previewLink).toBeVisible();
        await expect(previewLink).toHaveAttribute('href', /\/admin\/puzzles\/\d+\/preview/);
    });

    test('Preview link navigates from puzzle list', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles');

        const previewRow = page.locator('tbody tr', { hasText: PREVIEW_PUZZLE_NAME });
        await previewRow.locator('a', { hasText: 'preview' }).click();

        await expect(page).toHaveURL(/\/admin\/puzzles\/\d+\/preview/);
        await expect(page.getByTestId('title')).toContainText('Admin');
        await expect(page.getByTestId('puzzle-shell')).toBeVisible();
    });

    test('Preview page renders puzzle with question and answer', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles');

        const previewRow = page.locator('tbody tr', { hasText: PREVIEW_PUZZLE_NAME });
        await previewRow.locator('a', { hasText: 'preview' }).click();

        const puzzle = new PuzzlePage(page);
        await expect(puzzle.shell).toBeVisible();
        await expect(puzzle.question).toBeVisible();

        await expect(page.locator('text=Answer:')).toBeVisible();
    });

    test('Preview page has back-to-edit link', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles');

        const previewRow = page.locator('tbody tr', { hasText: PREVIEW_PUZZLE_NAME });
        const previewHref = await previewRow
            .locator('a', { hasText: 'preview' })
            .getAttribute('href');
        await page.goto(previewHref!);

        const backLink = page.locator('a', { hasText: 'Back to edit' });
        await expect(backLink).toBeVisible();

        await backLink.click();
        await expect(page).toHaveURL(/\/admin\/puzzles\/\d+$/);
    });

    test('Edit page has preview link for existing puzzles', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles');

        const previewRow = page.locator('tbody tr', { hasText: PREVIEW_PUZZLE_NAME });
        await previewRow.locator('a', { hasText: 'edit' }).click();
        await expect(page).toHaveURL(/\/admin\/puzzles\/\d+$/);

        const previewLink = page.locator('a', { hasText: 'Preview' });
        await expect(previewLink).toBeVisible();
        await expect(previewLink).toHaveAttribute('href', /\/admin\/puzzles\/\d+\/preview/);
    });

    test('New puzzle page does not have preview link', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles/new');

        const previewLink = page.locator('a', { hasText: 'Preview' });
        await expect(previewLink).not.toBeVisible();
    });

    test('Submitting a guess in preview always shows wrong feedback', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles');

        const previewRow = page.locator('tbody tr', { hasText: PREVIEW_PUZZLE_NAME });
        await previewRow.locator('a', { hasText: 'preview' }).click();
        await expect(page).toHaveURL(/\/admin\/puzzles\/\d+\/preview/);

        const puzzle = new PuzzlePage(page);
        await expect(puzzle.shell).toBeVisible();

        if (await puzzle.answerInput.isVisible()) {
            await puzzle.submitAnswer('1');
            await puzzle.expectFeedback('Wrong');
        }
    });

    test('Non-admin cannot access preview page', async ({ page }) => {
        await loginAs(page, 'bob@example.com');
        await page.goto('/admin/puzzles/1/preview');
        await expect(page.getByTestId('puzzle-shell')).not.toBeVisible();
    });
});

test.describe('Admin puzzle CRUD', () => {
    test.describe.configure({ mode: 'serial' });

    test('Admin can create a puzzle', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles/new');

        await page.locator('input[type=date]').fill('2099-12-31');
        await page.locator('form select').first().selectOption('math');
        await page.locator("input[placeholder='Puzzle display name']").fill('E2E Test Puzzle');
        await page.locator('textarea').first().fill('What is 1+1?');
        await page.locator('input[type=text]').last().fill(''); // clear hint
        await page.locator('input[required][type=text]').fill('2');
        await page.locator('button[type=submit]').click();

        await page.waitForURL('/admin/puzzles');
        await expect(page.locator('text=E2E Test Puzzle')).toBeVisible();
        await expect(page.locator('text=2099-12-31')).toBeVisible();
    });

    test('Canvas builder multi-selects shapes to copy, move and delete', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await startNewAdminPuzzle(page, '2099-11-20', 'canvas', 'E2E Canvas Multiselect');
        const editor = page.getByTestId('canvas-editor');
        await editor.scrollIntoViewIfNeeded();
        const box = (await editor.boundingBox())!;
        const at = (fx: number, fy: number) =>
            [box.x + box.width * fx, box.y + box.height * fy] as const;
        const drag = async (from: readonly [number, number], to: readonly [number, number]) => {
            await page.mouse.move(...from);
            await page.mouse.down();
            await page.mouse.move(...to, { steps: 5 });
            await page.mouse.up();
        };
        const count = page.getByTestId('canvas-selection-count');
        const status = page.getByTestId('canvas-status');

        // Three rectangles in a row.
        await page.getByTestId('canvas-tool-rect').click();
        await drag(at(0.05, 0.1), at(0.2, 0.3));
        await drag(at(0.4, 0.1), at(0.55, 0.3));
        await drag(at(0.75, 0.1), at(0.9, 0.3));
        await expect(status).toContainText('3 / 200 shapes');

        // A box dragged around the first two selects just those.
        await page.getByTestId('canvas-tool-select').click();
        await drag(at(0.02, 0.05), at(0.6, 0.4));
        await expect(count).toHaveText('2 selected');
        await expect(page.getByTestId('canvas-selected-2')).toHaveCount(0);

        // Shift-click adds the third; Escape clears.
        await page.getByTestId('canvas-shape-2').click({ modifiers: ['Shift'], force: true });
        await expect(count).toHaveText('3 selected');
        await page.keyboard.press('Escape');
        await expect(count).toHaveCount(0);

        // Select two again, drag one to move both together.
        await drag(at(0.02, 0.05), at(0.6, 0.4));
        const before = await page.getByTestId('canvas-shape-1').boundingBox();
        await drag(at(0.47, 0.2), at(0.47, 0.6));
        const after = await page.getByTestId('canvas-shape-1').boundingBox();
        expect(after!.y).toBeGreaterThan(before!.y + 50);
        const moved = await page.getByTestId('canvas-shape-0').boundingBox();
        expect(moved!.y).toBeGreaterThan(before!.y + 50);

        // Copy and paste the pair, then delete the pasted pair.
        await page.keyboard.press('ControlOrMeta+c');
        await page.keyboard.press('ControlOrMeta+v');
        await expect(status).toContainText('5 / 200 shapes');
        await expect(count).toHaveText('2 selected');
        await page.getByTestId('canvas-delete').click();
        await expect(status).toContainText('3 / 200 shapes');

        // Select all and duplicate everything.
        await page.keyboard.press('ControlOrMeta+a');
        await expect(count).toHaveText('3 selected');
        await page.getByTestId('canvas-duplicate').click();
        await expect(status).toContainText('6 / 200 shapes');

        // Delete key removes the selected group.
        await page.keyboard.press('Delete');
        await expect(status).toContainText('3 / 200 shapes');
    });

    test.describe('Specialized builders', () => {
        test.describe.configure({ mode: 'default' });
        test.beforeEach(async ({ page }) => {
            await loginAs(page, ADMIN_EMAIL);
        });

        test('word editor', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-10-30', 'word', 'E2E Builder Word');
            await page.locator('textarea').first().fill('What word means daily puzzle?');
            await page.locator('input[required][type=text]').fill('routine');
            await saveAndExpectPuzzle(page, 'E2E Builder Word', '2099-10-30');
        });

        test('wordsearch builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-10-31', 'wordsearch', 'E2E Builder Wordsearch');
            await expect(page.getByTestId('wordsearch-builder')).toBeVisible();
            for (const [index, letter] of ['E', 'A', 'R', 'T', 'H'].entries()) {
                await page.getByTestId(`wordsearch-cell-0-${index}`).fill(letter);
            }
            await page.getByTestId('wordsearch-word-0').fill('EARTH');
            await page.getByTestId('wordsearch-theme').fill('Planet');
            await saveAndExpectPuzzle(page, 'E2E Builder Wordsearch', '2099-10-31');
        });

        test('numgrid builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-01', 'numgrid', 'E2E Builder Numgrid');
            await expect(page.getByTestId('numgrid-builder')).toBeVisible();
            await page.getByTestId('numgrid-answer').fill('11');
            await saveAndExpectPuzzle(page, 'E2E Builder Numgrid', '2099-11-01');
        });

        test('word-wheel builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-02', 'word-wheel', 'E2E Builder Word Wheel');
            await expect(page.getByTestId('word-wheel-builder')).toBeVisible();
            await page.getByTestId('word-wheel-letter-0-0').fill('S');
            await page.getByTestId('word-wheel-letter-0-1').fill('T');
            await page.getByTestId('word-wheel-letter-0-3').fill('R');
            await page.getByTestId('word-wheel-letter-0-4').fill('L');
            await page.getByTestId('word-wheel-letter-0-5').fill('I');
            await page.getByTestId('word-wheel-letter-0-7').fill('G');
            await page.getByTestId('word-wheel-answer-0').fill('STARLING');
            await saveAndExpectPuzzle(page, 'E2E Builder Word Wheel', '2099-11-02');
        });

        test('word ladder builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-03', 'ladder', 'E2E Builder Ladder');
            await expect(page.getByTestId('word-ladder-builder')).toBeVisible();
            await page.getByTestId('ladder-step-value-1').fill('Darn');
            await page.getByTestId('ladder-step-value-3').fill('Dark');
            await saveAndExpectPuzzle(page, 'E2E Builder Ladder', '2099-11-03');
        });

        test('word ladder v2 builder', async ({ page }) => {
            await startNewAdminPuzzle(
                page,
                '2099-11-12',
                'word-ladder-v2',
                'E2E Builder Ladder V2'
            );
            await expect(page.getByTestId('word-ladder-v2-builder')).toBeVisible();
            await page.getByTestId('ladder-v2-start').fill('cold');
            await page.getByTestId('ladder-v2-end').fill('warm');
            await saveAndExpectPuzzle(page, 'E2E Builder Ladder V2', '2099-11-12');
        });

        test('chess builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-13', 'chess', 'E2E Builder Chess');
            await expect(page.getByTestId('chess-builder')).toBeVisible();
            await page.getByRole('button', { name: 'Clear board' }).click();
            await page.getByTestId('piece-wk').click();
            await expect(page.getByTestId('piece-wk')).toHaveAttribute('aria-pressed', 'true');
            await page.locator('[data-square="f6"]').dispatchEvent('click');
            await page.getByTestId('piece-wq').click();
            await expect(page.getByTestId('piece-wq')).toHaveAttribute('aria-pressed', 'true');
            await page.locator('[data-square="g6"]').dispatchEvent('click');
            await page.getByTestId('piece-bk').click();
            await expect(page.getByTestId('piece-bk')).toHaveAttribute('aria-pressed', 'true');
            await page.locator('[data-square="h8"]').dispatchEvent('click');
            await page.getByTestId('chess-answer-select').selectOption('Qg7#');
            await saveAndExpectPuzzle(page, 'E2E Builder Chess', '2099-11-13');
        });

        test('crossword builder keeps clues on their words', async ({ page }) => {
            const clue = (dir: string, n: number) => page.getByTestId(`crossword-clue-${dir}-${n}`);
            await startNewAdminPuzzle(page, '2099-11-14', 'crossword', 'E2E Builder Crossword');
            await expect(page.getByTestId('crossword-builder')).toBeVisible();
            await page.getByTestId('crossword-grid-input').fill('CAT\nA#O\nBOW');
            await clue('across', 1).fill('Feline');
            await clue('across', 3).fill('Bend at the waist');

            // A new top row renumbers every word: CAT becomes 4 across, BOW 5 across.
            await page.getByTestId('crossword-grid-input').fill('DOG\nCAT\nA#O\nBOW');
            await expect(clue('across', 4)).toHaveValue('Feline');
            await expect(clue('across', 5)).toHaveValue('Bend at the waist');
            await expect(clue('across', 1)).toHaveValue('');
            await clue('across', 1).fill('Hound');
            for (const n of [1, 2, 3]) await clue('down', n).fill(`Down ${n}`);
            await saveAndExpectPuzzle(page, 'E2E Builder Crossword', '2099-11-14');

            await page
                .locator('tbody tr', { hasText: 'E2E Builder Crossword' })
                .getByRole('link', { name: 'edit' })
                .click();
            await expect(clue('across', 4)).toHaveValue('Feline');
            await expect(clue('down', 2)).toHaveValue('Down 2');
        });

        test('canvas builder draws, edits, undoes and saves shapes', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-19', 'canvas', 'E2E Builder Canvas');
            await expect(page.getByTestId('canvas-builder')).toBeVisible();
            // Palette: scenes start on the app background; swatches pick app colours.
            await expect(page.getByTestId('canvas-swatch-background-background')).toHaveAttribute(
                'aria-pressed',
                'true'
            );
            await page.getByTestId('canvas-swatch-stroke-orange').click();
            await page.getByTestId('canvas-swatch-fill-teal').click();

            const editor = page.getByTestId('canvas-editor');
            // Re-measured on every use: clicking a tool or swatch can scroll the page.
            const at = async (fx: number, fy: number) => {
                await editor.scrollIntoViewIfNeeded();
                const box = (await editor.boundingBox())!;
                return [box.x + box.width * fx, box.y + box.height * fy] as const;
            };

            // Rectangle: drag out a box.
            await page.getByTestId('canvas-tool-rect').click();
            await page.mouse.move(...(await at(0.2, 0.2)));
            await page.mouse.down();
            await page.mouse.move(...(await at(0.5, 0.5)), { steps: 5 });
            await page.mouse.up();
            await expect(page.getByTestId('canvas-shape-0')).toHaveCount(1);
            await expect(page.getByTestId('canvas-status')).toContainText('1 / 200 shapes');
            await expect(page.getByTestId('canvas-shape-0')).toHaveAttribute('stroke', '#ff9f43');
            await expect(page.getByTestId('canvas-shape-0')).toHaveAttribute('fill', '#4ecca3');

            // Ellipse then undo removes it, redo brings it back.
            await page.getByTestId('canvas-tool-ellipse').click();
            await page.mouse.move(...(await at(0.6, 0.6)));
            await page.mouse.down();
            await page.mouse.move(...(await at(0.9, 0.9)), { steps: 5 });
            await page.mouse.up();
            await expect(page.getByTestId('canvas-shape-1')).toHaveCount(1);
            await page.getByTestId('canvas-undo').click();
            await expect(page.getByTestId('canvas-shape-1')).toHaveCount(0);
            await page.getByTestId('canvas-redo').click();
            await expect(page.getByTestId('canvas-shape-1')).toHaveCount(1);

            // Text label, with its content edited in the properties panel.
            await page.getByTestId('canvas-tool-text').click();
            await page.mouse.click(...(await at(0.1, 0.9)));
            await page.getByTestId('canvas-text').fill('Hello');
            await expect(page.getByTestId('canvas-shape-2')).toHaveText('Hello');

            // Select and delete the ellipse.
            await page.getByTestId('canvas-tool-select').click();
            await page.getByTestId('canvas-shape-1').click({ force: true });
            await page.getByTestId('canvas-delete').click();
            await expect(page.getByTestId('canvas-status')).toContainText('2 / 200 shapes');

            await page.getByTestId('canvas-answer').fill('rectangle|a box');
            await saveAndExpectPuzzle(page, 'E2E Builder Canvas', '2099-11-19');

            await page
                .locator('tbody tr', { hasText: 'E2E Builder Canvas' })
                .getByRole('link', { name: 'edit' })
                .click();
            await expect(page.getByTestId('canvas-status')).toContainText('2 / 200 shapes');
            await expect(page.getByTestId('canvas-shape-1')).toHaveText('Hello');
            await expect(page.getByTestId('canvas-answer')).toHaveValue('rectangle|a box');
        });

        test('number square builder works out the totals', async ({ page }) => {
            await startNewAdminPuzzle(
                page,
                '2099-11-18',
                'number-square',
                'E2E Builder Number Square'
            );
            await expect(page.getByTestId('number-square-builder')).toBeVisible();
            const grid = page.getByTestId('number-square-builder-grid');
            const solution = [2, 3, 4, 5, 1, 6, 3, 2, 2];
            for (const [i, n] of solution.entries()) {
                await page.getByTestId(`number-square-builder-cell-${i}`).fill(String(n));
            }
            await expect(grid).toContainText('9'); // 2 + 3 + 4 before any operator change
            await page.getByTestId('number-square-op-row-0-1').selectOption('*');
            await expect(grid).toContainText('14'); // 2 + 3 × 4
            for (const i of [0, 2, 4, 6, 8]) {
                await page.getByTestId(`number-square-given-toggle-${i}`).check();
            }
            await saveAndExpectPuzzle(page, 'E2E Builder Number Square', '2099-11-18');

            await page
                .locator('tbody tr', { hasText: 'E2E Builder Number Square' })
                .getByRole('link', { name: 'edit' })
                .click();
            await expect(page.getByTestId('number-square-builder-cell-1')).toHaveValue('3');
            await expect(page.getByTestId('number-square-op-row-0-1')).toHaveValue('*');
            await expect(page.getByTestId('number-square-given-toggle-4')).toBeChecked();
            await expect(page.getByTestId('number-square-given-toggle-1')).not.toBeChecked();
        });

        test('word square builder flags asymmetric words', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-17', 'word-square', 'E2E Builder Word Square');
            await expect(page.getByTestId('word-square-builder')).toBeVisible();
            await page.getByTestId('word-square-size').selectOption('3');
            await page.getByTestId('word-square-word-1').fill('the');
            await page.getByTestId('word-square-word-2').fill('ant');
            await expect(page.getByTestId('word-square-status')).toContainText('Not a word square');
            await page.getByTestId('word-square-word-2').fill('her');
            await page.getByTestId('word-square-word-3').fill('era');
            await expect(page.getByTestId('word-square-status')).not.toContainText(
                'Not a word square'
            );
            for (const n of [1, 2, 3]) {
                await page.getByTestId(`word-square-clue-input-${n}`).fill(`Clue ${n}`);
            }
            await saveAndExpectPuzzle(page, 'E2E Builder Word Square', '2099-11-17');

            await page
                .locator('tbody tr', { hasText: 'E2E Builder Word Square' })
                .getByRole('link', { name: 'edit' })
                .click();
            await expect(page.getByTestId('word-square-word-3')).toHaveValue('ERA');
            await expect(page.getByTestId('word-square-clue-input-2')).toHaveValue('Clue 2');
        });

        test('codeword builder keeps revealed letters through renumbering', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-16', 'codeword', 'E2E Builder Codeword');
            await expect(page.getByTestId('codeword-builder')).toBeVisible();
            await page.getByTestId('codeword-grid-input').fill('CAT\nA#O\nBOW');
            await expect(page.getByTestId('codeword-given-2')).toContainText('A · code 2');
            await page.getByTestId('codeword-given-2').click();
            await expect(page.getByTestId('codeword-status')).toContainText('6 distinct letters');
            await expect(page.getByTestId('codeword-status')).toContainText('1 starter letters');

            // A different grid shifts the codes: A becomes 5, and stays revealed.
            await page.getByTestId('codeword-grid-input').fill('THE\nE#N\nAND');
            await expect(page.getByTestId('codeword-given-5')).toContainText('A · code 5');
            await expect(page.getByTestId('codeword-given-5')).toHaveAttribute(
                'aria-pressed',
                'true'
            );
            await saveAndExpectPuzzle(page, 'E2E Builder Codeword', '2099-11-16');

            await page
                .locator('tbody tr', { hasText: 'E2E Builder Codeword' })
                .getByRole('link', { name: 'edit' })
                .click();
            await expect(page.getByTestId('codeword-given-5')).toHaveAttribute(
                'aria-pressed',
                'true'
            );
            await expect(page.getByTestId('codeword-status')).toContainText('1 starter letters');
        });

        test('sudoku builder saves and reloads', async ({ page }) => {
            const answer =
                '634915872915872634872634915349158726158726349726349158491587263587263491263491587';
            const grid =
                '000010002005000600870000005340100026100000040000009008400000000087003090203400080';
            await startNewAdminPuzzle(page, '2099-11-15', 'sudoku', 'E2E Builder Sudoku');
            await expect(page.getByTestId('sudoku-builder')).toBeVisible();
            for (let i = 0; i < 81; i++) {
                await page.getByTestId(`sudoku-builder-cell-${i}`).fill(answer[i]);
            }
            await page.getByTestId('sudoku-mode-givens').click();
            for (let i = 0; i < 81; i++) {
                if (grid[i] !== '0') await page.getByTestId(`sudoku-builder-cell-${i}`).click();
            }
            await expect(page.getByTestId('sudoku-builder-status')).toContainText('25 givens');
            await saveAndExpectPuzzle(page, 'E2E Builder Sudoku', '2099-11-15');

            await page
                .locator('tbody tr', { hasText: 'E2E Builder Sudoku' })
                .getByRole('link', { name: 'edit' })
                .click();
            await expect(page.getByTestId('sudoku-builder-cell-0')).toHaveValue('6');
            await expect(page.getByTestId('sudoku-builder-status')).toContainText('25 givens');
        });

        test('choice builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-04', 'choice', 'E2E Builder Choice');
            await expect(page.getByTestId('choice-builder')).toBeVisible();
            await page.getByTestId('choice-prompt').fill('Which option is correct?');
            await page.getByTestId('choice-option-0').fill('Wrong');
            await page.getByTestId('choice-option-1').fill('Right');
            await page.getByTestId('choice-correct-1').check();
            await saveAndExpectPuzzle(page, 'E2E Builder Choice', '2099-11-04');
        });

        test('order builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-05', 'order', 'E2E Builder Order');
            await expect(page.getByTestId('order-builder')).toBeVisible();
            await page.getByTestId('order-prompt').fill('Sort these alphabetically:');
            await page.getByTestId('order-item-0').fill('Beta');
            await page.getByTestId('order-item-1').fill('Alpha');
            await page.getByTestId('order-correct-down-0').click();
            await saveAndExpectPuzzle(page, 'E2E Builder Order', '2099-11-05');
        });

        test('match builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-06', 'match', 'E2E Builder Match');
            await expect(page.getByTestId('match-builder')).toBeVisible();
            await page.getByTestId('match-prompt').fill('Match each letter to its number:');
            await page.getByTestId('match-left-0').fill('A');
            await page.getByTestId('match-right-0').fill('One');
            await page.getByTestId('match-left-1').fill('B');
            await page.getByTestId('match-right-1').fill('Two');
            await page.getByTestId('match-right-down-0').click();
            await saveAndExpectPuzzle(page, 'E2E Builder Match', '2099-11-06');
        });

        test('connections builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-07', 'connections', 'E2E Builder Connections');
            await expect(page.getByTestId('connections-builder')).toBeVisible();
            await page.getByTestId('connections-prompt').fill('Group these words:');
            await page.getByTestId('connections-category-0').fill('Animals');
            await page.getByTestId('connections-item-0-0').fill('Cat');
            await page.getByTestId('connections-item-0-1').fill('Dog');
            await page.getByTestId('connections-category-1').fill('Colors');
            await page.getByTestId('connections-item-1-0').fill('Red');
            await page.getByTestId('connections-item-1-1').fill('Blue');
            await saveAndExpectPuzzle(page, 'E2E Builder Connections', '2099-11-07');
        });

        test('connections builder with more than 2 items per group', async ({ page }) => {
            await startNewAdminPuzzle(
                page,
                '2099-11-11',
                'connections',
                'E2E Builder Connections 4 Items'
            );
            await expect(page.getByTestId('connections-builder')).toBeVisible();

            await page.getByTestId('connections-add-item').click();
            await page.getByTestId('connections-add-item').click();

            await expect(page.getByTestId('connections-item-0-2')).toBeVisible();
            await expect(page.getByTestId('connections-item-0-3')).toBeVisible();
            await expect(page.getByTestId('connections-item-1-2')).toBeVisible();
            await expect(page.getByTestId('connections-item-1-3')).toBeVisible();

            await page.getByTestId('connections-prompt').fill('Group these by type:');
            await page.getByTestId('connections-category-0').fill('Fruits');
            await page.getByTestId('connections-item-0-0').fill('Apple');
            await page.getByTestId('connections-item-0-1').fill('Banana');
            await page.getByTestId('connections-item-0-2').fill('Cherry');
            await page.getByTestId('connections-item-0-3').fill('Date');
            await page.getByTestId('connections-category-1').fill('Vegetables');
            await page.getByTestId('connections-item-1-0').fill('Carrot');
            await page.getByTestId('connections-item-1-1').fill('Broccoli');
            await page.getByTestId('connections-item-1-2').fill('Spinach');
            await page.getByTestId('connections-item-1-3').fill('Kale');
            await saveAndExpectPuzzle(page, 'E2E Builder Connections 4 Items', '2099-11-11');
        });

        test('scrabble builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-08', 'scrabble', 'E2E Builder Scrabble');
            await expect(page.getByTestId('scrabble-builder')).toBeVisible();
            await page.getByTestId('scrabble-prompt').fill('Find the best word and score:');
            await page.getByTestId('scrabble-rack').fill('CORMANE');
            await page.getByTestId('scrabble-answer').fill('romance 34');
            await saveAndExpectPuzzle(page, 'E2E Builder Scrabble', '2099-11-08');
        });

        test('countdown builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-09', 'countdown', 'E2E Builder Countdown');
            await expect(page.getByTestId('countdown-builder')).toBeVisible();
            await page.getByTestId('countdown-target').fill('306');
            await page.getByTestId('countdown-numbers').fill('75,50,6,3,2,1');
            await expect(page.getByTestId('countdown-answer')).toHaveValue('306');
            await saveAndExpectPuzzle(page, 'E2E Builder Countdown', '2099-11-09');
        });

        test('clue-reveal builder', async ({ page }) => {
            await startNewAdminPuzzle(page, '2099-11-10', 'clue-reveal', 'E2E Builder Clue Reveal');
            await expect(page.getByTestId('clue-reveal-builder')).toBeVisible();
            await page.getByTestId('clue-reveal-prompt').fill('Who am I?');
            await page.getByTestId('clue-reveal-clue-0').fill('I wrote Hamlet.');
            await page.getByTestId('clue-reveal-clue-1').fill('I wrote Romeo and Juliet.');
            await page.getByTestId('clue-reveal-answer').fill('Shakespeare');
            await saveAndExpectPuzzle(page, 'E2E Builder Clue Reveal', '2099-11-10');
        });
    });

    test('Admin can edit a puzzle', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles');

        const row = page.locator('tbody tr', { hasText: 'E2E Test Puzzle' });
        await row.locator('a', { hasText: 'edit' }).click();
        await expect(page).toHaveURL(/\/admin\/puzzles\/\d+$/);

        const nameInput = page.locator("input[placeholder='Puzzle display name']");
        await nameInput.clear();
        await nameInput.fill('E2E Updated Puzzle');
        await page.locator('button[type=submit]').click();

        await page.waitForURL('/admin/puzzles');
        await expect(page.locator('text=E2E Updated Puzzle')).toBeVisible();
        await expect(page.locator('text=E2E Test Puzzle')).not.toBeVisible();
    });

    test('Admin can add an explanation to a puzzle', async ({ page }) => {
        const explanation = 'Adding the two ones gives two.';

        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles');

        const row = page.locator('tbody tr', { hasText: 'E2E Updated Puzzle' });
        await row.locator('a', { hasText: 'edit' }).click();
        await expect(page).toHaveURL(/\/admin\/puzzles\/\d+$/);

        const explanationTextarea = page.locator(
            "textarea[placeholder='Explain the logic behind the answer']"
        );
        await explanationTextarea.fill(explanation);
        await page.locator('button[type=submit]').click();

        await page.waitForURL('/admin/puzzles');
        await row.locator('a', { hasText: 'edit' }).click();
        await expect(explanationTextarea).toHaveValue(explanation);
    });

    test('Admin can delete a puzzle', async ({ page }) => {
        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles');

        const row = page.locator('tbody tr', { hasText: 'E2E Updated Puzzle' });
        await expect(row).toBeVisible();

        page.on('dialog', (dialog) => dialog.accept());
        await row.locator('button', { hasText: 'delete' }).click();

        await expect(row).not.toBeVisible();
    });

    test('Admin can delete a puzzle with completion events', async ({ page }) => {
        const { puzzleId, puzzleName } = createPuzzleWithCompletionEvent();
        expect(countCompletionEventsForPuzzle(puzzleId)).toBe(1);

        await loginAs(page, ADMIN_EMAIL);
        await page.goto('/admin/puzzles');

        const row = page.locator('tbody tr', { hasText: puzzleName });
        await expect(row).toBeVisible();

        page.on('dialog', (dialog) => dialog.accept());
        await row.locator('button', { hasText: 'delete' }).click();

        await expect(row).not.toBeVisible();
        expect(countCompletionEventsForPuzzle(puzzleId)).toBe(0);
    });
});
