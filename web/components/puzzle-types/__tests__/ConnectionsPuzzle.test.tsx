import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConnectionsPuzzle from '../ConnectionsPuzzle';
import { Puzzle } from '@/lib/api';

afterEach(cleanup);

const QUESTION = JSON.stringify({
    prompt: 'Group these:',
    items: ['Cobra', 'Mamba', 'Java', 'Ruby'],
    categories: ['Snakes', 'Languages'],
});

// The API strips `categories` from the question until the puzzle is solved
// (backend/app/routers/puzzle.py `_strip_sensitive`); `total_hints` is the
// only reliable category count at that point.
const STRIPPED_QUESTION = JSON.stringify({
    prompt: 'Group these:',
    items: ['Cobra', 'Mamba', 'Java', 'Ruby'],
});

function makePuzzle(question = QUESTION, totalHints = 2): Puzzle {
    return {
        id: 1,
        puzzle_date: '2026-01-01',
        puzzle_type: 'connections',
        puzzle_name: 'Test Connections',
        question,
        hint: null,
        has_hint: true,
        total_hints: totalHints,
        puzzle_number: 1,
    };
}

function play(
    puzzle = makePuzzle(),
    props: Partial<React.ComponentProps<typeof ConnectionsPuzzle>> = {}
) {
    render(
        <ConnectionsPuzzle
            puzzle={puzzle}
            solved={false}
            onSubmit={vi.fn()}
            loading={false}
            hint={null}
            {...props}
        />
    );
    return userEvent.setup();
}

async function stage(user: ReturnType<typeof userEvent.setup>, ...items: string[]) {
    for (const name of items) await user.click(screen.getByRole('button', { name, exact: true }));
    await user.click(screen.getByRole('button', { name: 'Group selected' }));
}

it('shows only the category hints already revealed', () => {
    play(makePuzzle(), { hint: 'Snakes' });
    expect(screen.getByTestId('connections-hints')).toHaveTextContent('Snakes');
    expect(screen.queryByText(/Languages/)).toBeNull();
});

it('stages groups, lets the player edit one, and submits the original item indices', async () => {
    const onSubmit = vi.fn();
    const user = play(makePuzzle(STRIPPED_QUESTION, 2), { onSubmit });
    expect(screen.getByText('0 / 2 groups')).toBeVisible();
    expect(screen.getByTestId('submit-btn')).toBeDisabled();

    await stage(user, 'Mamba', 'Cobra');
    await user.click(screen.getByRole('button', { name: 'Edit group 1' }));
    expect(screen.getByRole('button', { name: 'Cobra' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('submit-btn')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Group selected' }));
    await stage(user, 'Ruby', 'Java');

    await user.click(screen.getByTestId('submit-btn'));
    expect(onSubmit).toHaveBeenCalledWith('0,1|2,3');
});

it('uses the supplied group count when categories are stripped', async () => {
    const items = 'ABCDEFGHIJ'.split('');
    const onSubmit = vi.fn();
    const user = play(makePuzzle(JSON.stringify({ prompt: 'Group these:', items }), 5), {
        onSubmit,
    });
    for (let i = 0; i < items.length; i += 2) await stage(user, items[i], items[i + 1]);
    expect(screen.getByText('5 / 5 groups')).toBeVisible();
    await user.click(screen.getByTestId('submit-btn'));
    expect(onSubmit).toHaveBeenCalledWith('0,1|2,3|4,5|6,7|8,9');
});

it('disables play while loading', () => {
    play(makePuzzle(), { loading: true });
    expect(screen.getByRole('button', { name: 'Cobra' })).toBeDisabled();
    expect(screen.getByTestId('submit-btn')).toBeDisabled();
});

it('hides submit when solved', () => {
    play(makePuzzle(), { solved: true });
    expect(screen.queryByTestId('submit-btn')).toBeNull();
});
