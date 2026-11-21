import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import WordSquareBuilder from '../WordSquareBuilder';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({ api: { admin: { generateWordSquares: vi.fn() } } }));
const generate = vi.mocked(api.admin.generateWordSquares);
const square = ['BALL', 'AREA', 'LEAD', 'LADY'];

beforeEach(() => {
    generate.mockReset();
    generate.mockResolvedValue({ candidates: [square], truncated: false });
});
afterEach(cleanup);

function setup(answer = '', clues = ['', '', '', '']) {
    const onChange = vi.fn();
    render(
        <WordSquareBuilder
            question={JSON.stringify({ size: 4, prompt: 'Fill it', clues })}
            answer={answer}
            onChange={onChange}
        />
    );
    return onChange;
}

describe('WordSquareBuilder generation', () => {
    it('previews candidates without changing rows until one is chosen', async () => {
        const onChange = setup();
        fireEvent.change(screen.getByTestId('word-square-starting-word'), {
            target: { value: 'ball' },
        });
        fireEvent.click(screen.getByTestId('word-square-generate'));
        expect(generate).toHaveBeenCalledWith(4, 'BALL', []);
        await screen.findByRole('button', { name: 'Use square 1' });
        expect(screen.getByTestId('word-square-word-1')).toHaveValue('');
        fireEvent.click(screen.getByRole('button', { name: 'Use square 1' }));
        expect(screen.getByTestId('word-square-word-4')).toHaveValue('LADY');
        expect(onChange.mock.calls.at(-1)![1]).toBe('BALLAREALEADLADY');
        expect(JSON.parse(onChange.mock.calls.at(-1)![0]).prompt).toBe('Fill it');
    });

    it('sends existing partial rows for completion', async () => {
        setup();
        fireEvent.change(screen.getByTestId('word-square-word-2'), { target: { value: 'ar' } });
        fireEvent.click(screen.getByTestId('word-square-complete'));
        await screen.findByRole('button', { name: 'Use square 1' });
        expect(generate).toHaveBeenCalledWith(4, '', ['', 'AR', '', '']);
    });

    it('keeps clues only for unchanged words', async () => {
        const onChange = setup('BALLAREALEADLADS', ['Dance', 'Region', 'Guide', 'Boys']);
        fireEvent.click(screen.getByTestId('word-square-generate'));
        fireEvent.click(await screen.findByRole('button', { name: 'Use square 1' }));
        expect(JSON.parse(onChange.mock.calls.at(-1)![0]).clues).toEqual([
            'Dance',
            'Region',
            'Guide',
            '',
        ]);
    });

    it('disables editing during search and displays empty/truncated results', async () => {
        let resolve!: (value: { candidates: string[][]; truncated: boolean }) => void;
        generate.mockReturnValue(
            new Promise((done) => {
                resolve = done;
            })
        );
        setup();
        fireEvent.click(screen.getByTestId('word-square-generate'));
        expect(screen.getByTestId('word-square-size')).toBeDisabled();
        expect(screen.getByTestId('word-square-generate')).toBeDisabled();
        resolve({ candidates: [], truncated: true });
        await waitFor(() =>
            expect(screen.getByRole('status')).toHaveTextContent(
                'No candidates found before the search limit'
            )
        );
        expect(screen.getByTestId('word-square-generate')).not.toBeDisabled();
    });

    it('shows API errors and permits retry', async () => {
        generate.mockRejectedValueOnce(new Error('Starting word must have 4 letters'));
        setup();
        fireEvent.click(screen.getByTestId('word-square-generate'));
        await waitFor(() =>
            expect(screen.getByRole('status')).toHaveTextContent(
                'Starting word must have 4 letters'
            )
        );
        fireEvent.click(screen.getByTestId('word-square-generate'));
        await screen.findByRole('button', { name: 'Use square 1' });
    });

    it('discards stale candidates when size or rows change', async () => {
        setup();
        fireEvent.click(screen.getByTestId('word-square-generate'));
        await screen.findByRole('button', { name: 'Use square 1' });
        fireEvent.change(screen.getByTestId('word-square-size'), { target: { value: '3' } });
        expect(screen.queryByRole('button', { name: 'Use square 1' })).not.toBeInTheDocument();
        fireEvent.click(screen.getByTestId('word-square-generate'));
        expect(generate).toHaveBeenLastCalledWith(3, '', []);
        await screen.findByRole('button', { name: 'Use square 1' });
        fireEvent.change(screen.getByTestId('word-square-word-1'), { target: { value: 'THE' } });
        expect(screen.queryByRole('button', { name: 'Use square 1' })).not.toBeInTheDocument();
    });
});
