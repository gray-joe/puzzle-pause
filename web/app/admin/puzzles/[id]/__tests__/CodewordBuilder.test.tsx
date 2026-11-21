import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import CodewordBuilder from '../CodewordBuilder';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({ api: { admin: { checkCodewordWords: vi.fn() } } }));
const checkWords = vi.mocked(api.admin.checkCodewordWords);

beforeEach(() => {
    checkWords.mockReset();
    checkWords.mockResolvedValue({ invalid_words: [] });
});
afterEach(cleanup);

function setup() {
    const onChange = vi.fn();
    render(
        <form>
            <CodewordBuilder question="" answer="" onChange={onChange} />
            <button type="submit">Save</button>
        </form>
    );
    return { onChange, input: screen.getByTestId('codeword-grid-input') as HTMLTextAreaElement };
}

describe('CodewordBuilder', () => {
    it('loads a saved puzzle and its starter letters', () => {
        const onChange = vi.fn();
        render(
            <CodewordBuilder
                question={JSON.stringify({
                    prompt: 'Decode this',
                    cells: [
                        [8, 2, 3],
                        [2, 0, 4],
                        [5, 4, 6],
                    ],
                    givens: { '8': 'C' },
                })}
                answer="CATA#OBOW"
                onChange={onChange}
            />
        );
        expect(screen.getByTestId('codeword-prompt')).toHaveValue('Decode this');
        expect(screen.getByTestId('codeword-grid-input')).toHaveValue('CAT\nA#O\nBOW');
        expect(screen.getByTestId('codeword-given-1')).toHaveAttribute('aria-pressed', 'true');
        expect(JSON.parse(onChange.mock.calls.at(-1)![0]).givens).toEqual({ '1': 'C' });
    });

    it('enforces grid size limits and rejects all-black grids', () => {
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

    it('previews the solution and only shows starter letters in player view', () => {
        const { onChange } = setup();
        expect(screen.getByTestId('codeword-preview-cell-0')).toHaveTextContent('C');
        fireEvent.click(screen.getByRole('button', { name: 'Player view' }));
        expect(screen.getByTestId('codeword-preview-cell-0')).not.toHaveTextContent('C');
        fireEvent.click(screen.getByTestId('codeword-given-2'));
        expect(screen.getByTestId('codeword-preview-cell-1')).toHaveTextContent('A');
        expect(screen.getByTestId('codeword-preview-cell-3')).toHaveTextContent('A');
        expect(screen.getByTestId('codeword-status')).toHaveTextContent(
            '1 starter letters · 2/8 letter cells revealed (25%)'
        );
        expect(JSON.parse(onChange.mock.calls.at(-1)![0]).givens).toEqual({ '2': 'A' });
        fireEvent.click(screen.getByRole('button', { name: 'Clear starters' }));
        expect(screen.getByTestId('codeword-preview-cell-1')).not.toHaveTextContent('A');
        expect(screen.getByTestId('codeword-status')).toHaveTextContent('0 starter letters');
    });

    it('reports shape and character errors without silently stripping input or updating saved data', () => {
        const { input, onChange } = setup();
        onChange.mockClear();
        fireEvent.change(input, { target: { value: 'CAT\nA #O\n\nBOW' } });
        expect(input.value).toBe('CAT\nA #O\n\nBOW');
        expect(screen.getByText('Row 2 has 4 cells; expected 3.')).toBeVisible();
        expect(screen.getByText('Row 3 has 0 cells; expected 3.')).toBeVisible();
        expect(screen.getByText(/Row 2: use only letters/)).toBeVisible();
        expect(input.checkValidity()).toBe(false);
        expect(onChange).not.toHaveBeenCalled();
        expect(screen.queryByTestId('codeword-preview')).not.toBeInTheDocument();
        fireEvent.change(input, { target: { value: 'cat\na#o\nbow' } });
        expect(input.checkValidity()).toBe(true);
        expect(onChange.mock.calls.at(-1)![1]).toBe('CATA#OBOW');
    });

    it('checks across/down words and highlights every invalid occurrence', async () => {
        checkWords.mockResolvedValue({ invalid_words: ['CAT'] });
        const { input } = setup();
        await waitFor(() =>
            expect(
                screen.getByText('1 invalid word — select a word below to locate it.')
            ).toBeVisible()
        );
        expect(checkWords).toHaveBeenCalledWith(['BOW', 'CAB', 'CAT', 'TOW']);
        expect(screen.getByTestId('codeword-preview-cell-0')).toHaveAttribute(
            'aria-label',
            expect.stringContaining('invalid word')
        );
        expect(screen.getByTestId('codeword-preview-cell-2')).toHaveAttribute(
            'aria-label',
            expect.stringContaining('invalid word')
        );
        expect(screen.getByTestId('codeword-preview-cell-3')).not.toHaveAttribute(
            'aria-label',
            expect.stringContaining('invalid word')
        );
        expect(input.checkValidity()).toBe(false);
        fireEvent.click(screen.getByRole('button', { name: 'CAT (r1, c1) — invalid' }));
        expect(screen.getByRole('button', { name: 'CAT (r1, c1) — invalid' })).toHaveAttribute(
            'aria-pressed',
            'true'
        );
    });

    it('ignores obsolete dictionary responses and clears stale invalid highlights', async () => {
        let resolveOld!: (result: { invalid_words: string[] }) => void;
        checkWords.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolveOld = resolve;
                })
        );
        const { input } = setup();
        await waitFor(() => expect(checkWords).toHaveBeenCalledTimes(1));
        fireEvent.change(input, { target: { value: 'DOG\nA#O\nBOW' } });
        resolveOld({ invalid_words: ['CAT'] });
        await waitFor(() => expect(checkWords).toHaveBeenCalledTimes(2));
        await waitFor(() =>
            expect(screen.getByText(/All 4 across\/down words passed/)).toBeVisible()
        );
        expect(input.checkValidity()).toBe(true);
        expect(
            within(screen.getByTestId('codeword-preview')).queryByLabelText(/invalid word/)
        ).not.toBeInTheDocument();
    });

    it('handles failed checks with a retry', async () => {
        checkWords.mockRejectedValueOnce(new Error('offline'));
        setup();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible());
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
        await waitFor(() =>
            expect(screen.getByText(/All 4 across\/down words passed/)).toBeVisible()
        );
    });

    it('keeps starters through renumbering but excludes removed letters from coverage', () => {
        const { input, onChange } = setup();
        fireEvent.click(screen.getByTestId('codeword-given-1'));
        fireEvent.change(input, { target: { value: 'ACT\nA#O\nBOW' } });
        expect(JSON.parse(onChange.mock.calls.at(-1)![0]).givens).toEqual({ '2': 'C' });
        fireEvent.change(input, { target: { value: 'ART\nA#O\nBOW' } });
        expect(screen.getByTestId('codeword-status')).toHaveTextContent('0 starter letters · 0/8');
        expect(JSON.parse(onChange.mock.calls.at(-1)![0]).givens).toEqual({});
    });
});
