import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MatchPuzzle from '../MatchPuzzle';
import type { Puzzle } from '@/lib/api';

const puzzle = {
    id: 7,
    puzzle_type: 'match',
    question: JSON.stringify({
        prompt: 'Match these',
        left: ['Zeus', 'Hermes'],
        right: ['Mercury', 'Jupiter'],
    }),
} as Puzzle;
afterEach(cleanup);

function mount() {
    const onSubmit = vi.fn();
    const onProgress = vi.fn();
    render(
        <MatchPuzzle
            puzzle={puzzle}
            solved={false}
            loading={false}
            onSubmit={onSubmit}
            onProgress={onProgress}
        />
    );
    return { onSubmit, onProgress };
}

describe('matching interaction', () => {
    it('keeps matches while opening help and explains submission eligibility', async () => {
        const user = userEvent.setup();
        mount();
        expect(screen.getByTestId('submit-btn')).toBeDisabled();
        expect(screen.getByText('0 of 2 matched')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /Zeus/ }));
        await user.click(screen.getByRole('button', { name: 'Jupiter' }));
        await user.click(screen.getByText('How to play'));
        expect(screen.getByRole('button', { name: /Zeus/ })).toHaveTextContent('→ Jupiter');
        expect(screen.getByText('1 of 2 matched')).toBeInTheDocument();
        expect(screen.getByTestId('submit-btn')).toBeDisabled();
    });

    it('announces selection and provides direct keyboard access to answers', async () => {
        const user = userEvent.setup();
        mount();
        const zeus = screen.getByRole('button', { name: /Zeus/ });
        const mercury = screen.getByRole('button', { name: 'Mercury' });
        expect(mercury).toBeDisabled();
        zeus.focus();
        await user.keyboard('{Enter}');
        expect(zeus).toHaveAttribute('aria-pressed', 'true');
        expect(
            screen.getByText('Zeus selected. Choose its partner on the right.')
        ).toBeInTheDocument();
        expect(mercury).toHaveFocus();
        await user.tab();
        await user.keyboard(' ');
        expect(zeus).toHaveFocus();
        expect(zeus).toHaveTextContent('→ Jupiter');
        expect(zeus).toHaveAttribute('aria-pressed', 'false');
    });

    it('counts unique matches after reassignment and submits the full mapping', async () => {
        const user = userEvent.setup();
        const { onSubmit, onProgress } = mount();
        await user.click(screen.getByRole('button', { name: /Zeus/ }));
        await user.click(screen.getByRole('button', { name: 'Jupiter' }));
        await user.click(screen.getByRole('button', { name: /Hermes/ }));
        await user.click(screen.getByRole('button', { name: 'Jupiter' }));
        expect(screen.getByRole('button', { name: /Zeus/ })).not.toHaveTextContent('→');
        expect(screen.getByText('1 of 2 matched')).toBeInTheDocument();
        expect(onProgress).toHaveBeenLastCalledWith(['', '1']);
        await user.click(screen.getByRole('button', { name: /Zeus/ }));
        await user.click(screen.getByRole('button', { name: 'Mercury' }));
        expect(screen.getByText('2 of 2 matched')).toBeInTheDocument();
        await user.click(screen.getByTestId('submit-btn'));
        expect(onSubmit).toHaveBeenCalledWith('0,1');
    });
});
