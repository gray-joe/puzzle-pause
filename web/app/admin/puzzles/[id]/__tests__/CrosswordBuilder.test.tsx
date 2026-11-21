import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import CrosswordBuilder from '../CrosswordBuilder';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({ api: { admin: { checkCodewordWords: vi.fn() } } }));
const checkWords = vi.mocked(api.admin.checkCodewordWords);
const clues = {
    across: { '1': 'Feline', '3': 'Ribbon knot' },
    down: { '1': 'Taxi', '2': 'Pull a vehicle' },
};
const question = JSON.stringify({ prompt: 'Mini', layout: ['...', '.#.', '...'], clues });

beforeEach(() => {
    checkWords.mockReset();
    checkWords.mockResolvedValue({ invalid_words: [] });
});
afterEach(cleanup);

function setup(saved = true) {
    const onChange = vi.fn();
    render(
        <form data-testid="form">
            <CrosswordBuilder
                question={saved ? question : ''}
                answer={saved ? 'CATA#OBOW' : ''}
                onChange={onChange}
            />
            <button type="submit">Save</button>
        </form>
    );
    return { onChange, input: screen.getByTestId('crossword-grid-input') as HTMLTextAreaElement };
}

function clue(direction: string, number: number) {
    return screen.getByTestId(`crossword-clue-${direction}-${number}`);
}

describe('CrosswordBuilder improvements', () => {
    it('shows numbered solution and player previews, without answers in player preview', () => {
        setup();
        expect(screen.getByTestId('crossword-preview-cell-0')).toHaveTextContent('1C');
        fireEvent.click(screen.getByRole('button', { name: 'Player view' }));
        expect(screen.getByTestId('crossword-preview-cell-0')).toHaveTextContent('1');
        expect(screen.getByTestId('crossword-preview-cell-0')).not.toHaveTextContent('C');
        const playerClues = screen.getByLabelText('Player clues');
        expect(within(playerClues).getByText('1. Feline (3)')).toBeVisible();
        expect(screen.getByTestId('crossword-preview-cell-4')).toBeDisabled();
    });

    it('links clue focus to grid highlights and cycles direction at intersections', async () => {
        setup();
        fireEvent.focus(clue('across', 1));
        expect(screen.getByTestId('crossword-selected')).toHaveTextContent(
            '1 Across · CAT · 3 letters'
        );
        expect(screen.getByTestId('crossword-preview-cell-2')).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        expect(screen.getByTestId('crossword-preview-cell-3')).toHaveAttribute(
            'aria-pressed',
            'false'
        );
        fireEvent.click(screen.getByTestId('crossword-preview-cell-0'));
        await waitFor(() => expect(clue('down', 1)).toHaveFocus());
        expect(screen.getByTestId('crossword-selected')).toHaveTextContent(
            '1 Down · CAB · 3 letters'
        );
        fireEvent.click(screen.getByTestId('crossword-preview-cell-0'));
        await waitFor(() => expect(clue('across', 1)).toHaveFocus());
    });

    it('reports malformed grids without altering input or discarding clues', () => {
        const { input, onChange } = setup();
        onChange.mockClear();
        fireEvent.change(input, { target: { value: 'CAT\nA #O\n\nBOW' } });
        expect(input).toHaveValue('CAT\nA #O\n\nBOW');
        expect(screen.getByText('Row 2 has 4 cells; expected 3.')).toBeVisible();
        expect(screen.getByText('Row 3 has 0 cells; expected 3.')).toBeVisible();
        expect(screen.getByText(/Row 2: use only letters/)).toBeVisible();
        expect(input.checkValidity()).toBe(false);
        expect(onChange).not.toHaveBeenCalled();
        fireEvent.change(input, { target: { value: 'cat\na#o\nbow' } });
        expect(clue('across', 1)).toHaveValue('Feline');
        expect(input.checkValidity()).toBe(true);
        expect(onChange.mock.calls.at(-1)![1]).toBe('CATA#OBOW');
    });

    it('rejects grid size violations and a grid with no entries', () => {
        const { input } = setup();
        for (const value of [
            'CAT\nCAT',
            Array(26).fill('CAT').join('\n'),
            'CA\nCA\nCA',
            Array(3).fill('A'.repeat(26)).join('\n'),
            '###\n###\n###',
        ]) {
            fireEvent.change(input, { target: { value } });
            expect(input.checkValidity()).toBe(false);
        }
    });

    it('tracks missing clues, focuses actionable errors, and rejects whitespace clues', async () => {
        const { input } = setup(false);
        expect(screen.getByTestId('crossword-status')).toHaveTextContent('4 missing clues');
        expect(screen.getByText('Across — 0 of 2 clues complete')).toBeVisible();
        expect(input.checkValidity()).toBe(false);
        fireEvent.click(screen.getByRole('button', { name: '3 Across is missing a clue' }));
        await waitFor(() => expect(clue('across', 3)).toHaveFocus());
        fireEvent.click(screen.getByRole('button', { name: 'Next missing clue' }));
        await waitFor(() => expect(clue('across', 1)).toHaveFocus());
        fireEvent.change(clue('across', 1), { target: { value: '  ' } });
        expect(screen.getByTestId('crossword-status')).toHaveTextContent('4 missing clues');
        for (const [direction, number, text] of [
            ['across', 1, 'Feline'],
            ['across', 3, 'Knot'],
            ['down', 1, 'Taxi'],
            ['down', 2, 'Pull'],
        ] as const) {
            fireEvent.change(clue(direction, number), { target: { value: text } });
        }
        expect(input.checkValidity()).toBe(true);
        expect(screen.getByTestId('crossword-status')).toHaveTextContent('Ready to save');
    });

    it('filters completed clues and keeps the active unfinished field mounted while typing', () => {
        setup();
        fireEvent.change(clue('across', 3), { target: { value: '' } });
        fireEvent.click(screen.getByRole('checkbox', { name: 'Show unfinished only' }));
        expect(screen.queryByTestId('crossword-clue-across-1')).not.toBeInTheDocument();
        const field = clue('across', 3);
        fireEvent.focus(field);
        fireEvent.change(field, { target: { value: 'K' } });
        expect(field).toBeInTheDocument();
        fireEvent.change(field, { target: { value: 'Knot' } });
        expect(field).toHaveValue('Knot');
    });

    it('retains changed-answer clues with a review flag, without transferring duplicate clues', () => {
        const { input, onChange } = setup();
        fireEvent.change(input, { target: { value: 'BAT\nA#O\nBOW' } });
        expect(clue('across', 1)).toHaveValue('Feline');
        expect(screen.getAllByText('Answer changed—review clue.')).toHaveLength(2);
        fireEvent.click(screen.getByRole('button', { name: 'Mark 1 Across reviewed' }));
        expect(screen.getAllByText('Answer changed—review clue.')).toHaveLength(1);
        expect(JSON.parse(onChange.mock.calls.at(-1)![0]).clues.across['1']).toBe('Feline');
    });

    it('preserves clues when entries change length or grid width changes', () => {
        const { input } = setup();
        fireEvent.change(input, { target: { value: 'CATS\nA#O#\nBOW#' } });
        expect(clue('across', 1)).toHaveValue('Feline');
        expect(clue('down', 1)).toHaveValue('Taxi');
        expect(clue('across', 3)).toHaveValue('Ribbon knot');
        expect(screen.getAllByText('Answer changed—review clue.')).toHaveLength(1);
    });

    it('supports independent clues for repeated answers and preserves them on reload', () => {
        const duplicateQuestion = JSON.stringify({
            prompt: 'Repeated',
            layout: ['...', '###', '...'],
            clues: { across: { '1': 'First feline', '2': 'Second feline' }, down: {} },
        });
        const onChange = vi.fn();
        render(
            <CrosswordBuilder question={duplicateQuestion} answer="CAT###CAT" onChange={onChange} />
        );
        expect(clue('across', 1)).toHaveValue('First feline');
        expect(clue('across', 2)).toHaveValue('Second feline');
        fireEvent.change(clue('across', 2), { target: { value: 'Different cat' } });
        expect(clue('across', 1)).toHaveValue('First feline');
        expect(JSON.parse(onChange.mock.calls.at(-1)![0]).clues.across).toEqual({
            '1': 'First feline',
            '2': 'Different cat',
        });
        expect(
            screen.getByText('Repeated answers: CAT. Each entry has its own clue.')
        ).toBeVisible();
        expect(screen.getByText('Grid has 2 disconnected sections.')).toBeVisible();
    });

    it('keeps dictionary warnings advisory and links them to entries', async () => {
        checkWords.mockResolvedValue({ invalid_words: ['CAT'] });
        const { input } = setup();
        await waitFor(() =>
            expect(
                screen.getByRole('button', { name: '1 Across · CAT — review answer' })
            ).toBeVisible()
        );
        expect(checkWords).toHaveBeenCalledWith(['BOW', 'CAB', 'CAT', 'TOW']);
        expect(input.checkValidity()).toBe(true);
        expect(screen.getByTestId('crossword-preview-cell-0')).toHaveAttribute(
            'aria-label',
            expect.stringContaining('review answer')
        );
        fireEvent.click(screen.getByRole('button', { name: '1 Across · CAT — review answer' }));
        await waitFor(() => expect(clue('across', 1)).toHaveFocus());
    });

    it('allows saving during dictionary failures and offers a retry', async () => {
        checkWords.mockRejectedValueOnce(new Error('offline'));
        const { input } = setup();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible());
        expect(input.checkValidity()).toBe(true);
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
        await waitFor(() =>
            expect(screen.getByText('All 4 answers found in the dictionary.')).toBeVisible()
        );
    });

    it('discards stale dictionary results after editing the grid', async () => {
        let resolveOld!: (result: { invalid_words: string[] }) => void;
        checkWords.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolveOld = resolve;
                })
        );
        const { input } = setup();
        await waitFor(() => expect(checkWords).toHaveBeenCalledTimes(1));
        fireEvent.change(input, { target: { value: 'BAT\nA#O\nBOW' } });
        resolveOld({ invalid_words: ['CAT'] });
        await waitFor(() => expect(checkWords).toHaveBeenCalledTimes(2));
        await waitFor(() =>
            expect(screen.getByText('All 4 answers found in the dictionary.')).toBeVisible()
        );
        expect(
            screen.queryByRole('button', { name: /CAT — review answer/ })
        ).not.toBeInTheDocument();
    });

    it('shows non-blocking isolated-cell and short-entry quality notes', () => {
        const { input } = setup();
        fireEvent.change(input, { target: { value: 'AB#\n###\n##C' } });
        fireEvent.change(clue('across', 1), { target: { value: 'First two letters' } });
        expect(screen.getByText('1 isolated cell belongs to no entry.')).toBeVisible();
        expect(
            screen.getByText('1 two-letter entry — supported, but worth reviewing.')
        ).toBeVisible();
        expect(input.checkValidity()).toBe(true);
    });
});
