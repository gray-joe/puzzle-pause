import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WordsearchPuzzle, { WordsearchSolution } from '../WordsearchPuzzle';
import PuzzleShell from '../PuzzleShell';
import type { Puzzle } from '@/lib/api';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
afterEach(cleanup);
const words = ['CAT', 'DOG', 'HEN', 'COW', 'PIG', 'FOX', 'OWL', 'ANT'];
const puzzle = {
    id: 123,
    puzzle_number: 123,
    puzzle_date: '2026-01-01',
    puzzle_type: 'wordsearch',
    puzzle_name: 'Animals',
    question: `${words.map((word) => word.padEnd(8, 'X').split('').join(' ')).join('\n')}\nFind: 8\nTheme: Animals`,
    has_hint: false,
    hint: null,
} as Puzzle;

describe('wordsearch answers', () => {
    it('labels eight compact fields and counts entered fields without claiming correctness', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn();
        render(
            <WordsearchPuzzle puzzle={puzzle} solved={false} loading={false} onSubmit={onSubmit} />
        );
        expect(screen.getAllByRole('textbox')).toHaveLength(8);
        expect(screen.getByTestId('wordsearch-progress')).toHaveTextContent('0 of 8 entered');
        expect(screen.getByTestId('submit-btn')).toBeDisabled();
        for (let i = 0; i < words.length; i++)
            await user.type(
                screen.getByRole('textbox', { name: `Found word ${i + 1}` }),
                words[i].toLowerCase()
            );
        expect(screen.getByTestId('wordsearch-progress')).toHaveTextContent('8 of 8 entered');
        await user.clear(screen.getByRole('textbox', { name: 'Found word 8' }));
        expect(screen.getByTestId('wordsearch-progress')).toHaveTextContent('7 of 8 entered');
        expect(screen.getByTestId('submit-btn')).toBeDisabled();
        await user.type(screen.getByRole('textbox', { name: 'Found word 8' }), 'ant-123');
        await user.click(screen.getByTestId('submit-btn'));
        expect(onSubmit).toHaveBeenCalledWith(words.join(' '));
        expect(screen.getByRole('textbox', { name: 'Found word 8' })).toHaveValue('ANT');
    });

    it.each([
        [false, false],
        [false, true],
        [true, false],
        [true, true],
    ])(
        'retains entries after wrong and failed submissions (archive %s, account %s)',
        async (isArchive, isLoggedIn) => {
            const user = userEvent.setup();
            const onAttempt = vi
                .fn()
                .mockResolvedValueOnce({ correct: false })
                .mockRejectedValueOnce(new Error('Offline'))
                .mockResolvedValueOnce({ correct: true, score: 85, answer: '~' + words.join(' ') });
            render(
                <PuzzleShell
                    puzzle={puzzle}
                    isArchive={isArchive}
                    isLoggedIn={isLoggedIn}
                    onAttempt={onAttempt}
                    onHint={vi.fn()}
                    onGiveUp={vi.fn()}
                />
            );
            for (let i = 0; i < words.length; i++)
                await user.type(
                    screen.getByRole('textbox', { name: `Found word ${i + 1}` }),
                    words[i]
                );
            await user.click(screen.getByTestId('submit-btn'));
            expect(await screen.findByText('Wrong. 1 incorrect guess.')).toBeInTheDocument();
            expect(screen.getByRole('textbox', { name: 'Found word 1' })).toHaveValue('CAT');
            await user.click(screen.getByTestId('submit-btn'));
            expect(await screen.findByText('Offline')).toBeInTheDocument();
            expect(screen.getByTestId('wordsearch-progress')).toHaveTextContent('8 of 8 entered');
            await user.click(screen.getByTestId('submit-btn'));
            expect(await screen.findByTestId('result-panel')).toBeInTheDocument();
            expect(screen.getByRole('table', { name: 'Wordsearch grid' })).toBeInTheDocument();
            expect(screen.getAllByRole('button', { pressed: false }).length).toBeGreaterThanOrEqual(
                8
            );
        }
    );
});

describe('wordsearch solution', () => {
    it('highlights overlapping words and isolates a selected path with accessible locations', async () => {
        const user = userEvent.setup();
        const { container } = render(
            <WordsearchSolution question={'C A T\nO X X\nW X X\nFind: 2'} answer="~CAT COW" />
        );
        expect(container.querySelectorAll('[data-highlighted="true"]')).toHaveLength(5);
        const cat = screen.getByRole('button', { name: /CAT Row 1 column 1 to row 1 column 3/ });
        await user.click(cat);
        expect(cat).toHaveAttribute('aria-pressed', 'true');
        expect(container.querySelectorAll('[data-highlighted="true"]')).toHaveLength(3);
        expect(screen.getByRole('status')).toHaveTextContent(
            'CAT: Row 1 column 1 to row 1 column 3'
        );
        await user.click(cat);
        expect(container.querySelectorAll('[data-highlighted="true"]')).toHaveLength(5);
    });

    it('still lists answers whose locations cannot be recovered', () => {
        render(<WordsearchSolution question={'C A\nT\nFind: 2'} answer="~CAT DOG" />);
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'CAT Location unavailable' })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'DOG Location unavailable' })
        ).toBeInTheDocument();
    });
});
