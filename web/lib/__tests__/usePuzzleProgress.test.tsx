import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, Puzzle, PuzzleProgress } from '../api';
import { ProgressMetadata, usePuzzleProgress, validEntries } from '../usePuzzleProgress';

vi.mock('../api', async (importOriginal) => {
    const original = await importOriginal<typeof import('../api')>();
    return { ...original, api: { progress: { get: vi.fn(), save: vi.fn() } } };
});
const puzzle = {
    id: 42,
    puzzle_type: 'sudoku',
    question: JSON.stringify({ grid: '0'.repeat(81) }),
} as Puzzle;
const blank = () => Array(81).fill('') as string[];
const meta: ProgressMetadata = {
    opened_at: '2026-01-01T12:00:00Z',
    incorrect_guesses: 0,
    hint_used: 0,
    hint: null,
};
const remote = (overrides: Partial<PuzzleProgress> = {}): PuzzleProgress => ({
    version: 0,
    question: puzzle.question,
    entries: null,
    completed: false,
    ...meta,
    ...overrides,
});
const key = (user: number | string = 'guest') => `puzzle-progress:v1:${user}:42`;
function local(user: number | string, entries = blank(), options = {}) {
    localStorage.setItem(
        key(user),
        JSON.stringify({
            schema: 1,
            question: puzzle.question,
            entries,
            metadata: meta,
            serverVersion: 0,
            dirty: true,
            ...options,
        })
    );
}
function setup(userId: number | null | undefined = null, completed = false) {
    const onRestore = vi.fn();
    return {
        ...renderHook(() =>
            usePuzzleProgress({ puzzle, userId, completed, metadata: meta, onRestore })
        ),
        onRestore,
    };
}
beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(api.progress.get).mockResolvedValue(remote());
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

async function debounce() {
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 700));
    });
}

describe('hybrid puzzle progress', () => {
    it('saves guest entries immediately and restores after remount', async () => {
        const first = setup();
        await waitFor(() => expect(first.result.current.ready).toBe(true));
        const values = blank();
        values[0] = '7';
        act(() => first.result.current.changeEntries(values));
        expect(JSON.parse(localStorage.getItem(key())!).entries[0]).toBe('7');
        first.unmount();
        const second = setup();
        await waitFor(() => expect(second.result.current.ready).toBe(true));
        expect(second.result.current.initialEntries?.[0]).toBe('7');
        expect(api.progress.get).not.toHaveBeenCalled();
    });

    it('restores guest timer, hints and incorrect guesses', async () => {
        const savedMeta = { ...meta, incorrect_guesses: 2, hint_used: 1, hint: 'Try this' };
        local('guest', blank(), { metadata: savedMeta });
        const hook = setup();
        await waitFor(() => expect(hook.onRestore).toHaveBeenCalledWith(savedMeta));
    });

    it('loads account state before allowing edits and debounces server saves', async () => {
        const values = blank();
        values[2] = '4';
        vi.mocked(api.progress.get).mockResolvedValue(remote({ entries: values, version: 3 }));
        vi.mocked(api.progress.save).mockResolvedValue(remote({ version: 4 }));
        const hook = setup(7);
        expect(hook.result.current.ready).toBe(false);
        await waitFor(() => expect(hook.result.current.ready).toBe(true));
        expect(hook.result.current.initialEntries).toEqual(values);
        const next = [...values];
        next[3] = '5';
        act(() => {
            hook.result.current.changeEntries(next);
            hook.result.current.changeEntries([...next]);
        });
        expect(api.progress.save).not.toHaveBeenCalled();
        await debounce();
        expect(api.progress.save).toHaveBeenCalledTimes(1);
        expect(api.progress.save).toHaveBeenCalledWith(42, 3, puzzle.question, next);
        expect(JSON.parse(localStorage.getItem(key(7))!).dirty).toBe(false);
    });

    it('retains unsynced changes offline and retries on reconnect', async () => {
        vi.mocked(api.progress.get).mockRejectedValueOnce(new Error('offline'));
        vi.mocked(api.progress.save).mockResolvedValue(remote({ version: 1 }));
        const hook = setup(7);
        await waitFor(() => expect(hook.result.current.ready).toBe(true));
        const values = blank();
        values[1] = '2';
        act(() => hook.result.current.changeEntries(values));
        act(() => window.dispatchEvent(new Event('online')));
        await waitFor(() =>
            expect(api.progress.save).toHaveBeenCalledWith(42, 0, puzzle.question, values)
        );
        expect(JSON.parse(localStorage.getItem(key(7))!).entries).toEqual(values);
    });

    it('can retry a failed account load before any entries are edited', async () => {
        const values = blank();
        values[0] = '6';
        vi.mocked(api.progress.get)
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce(remote({ entries: values, version: 4 }));
        const hook = setup(7);
        await waitFor(() => expect(hook.result.current.ready).toBe(true));
        expect(hook.result.current.initialEntries).toBeNull();
        act(() => hook.result.current.retry());
        await waitFor(() => expect(hook.result.current.initialEntries).toEqual(values));
        expect(api.progress.save).not.toHaveBeenCalled();
    });

    it('saves edits made while an earlier request is in flight', async () => {
        let finish!: (value: PuzzleProgress) => void;
        vi.mocked(api.progress.save)
            .mockImplementationOnce(
                () =>
                    new Promise((resolve) => {
                        finish = resolve;
                    })
            )
            .mockResolvedValueOnce(remote({ version: 2 }));
        const hook = setup(7);
        await waitFor(() => expect(hook.result.current.ready).toBe(true));
        const first = blank();
        first[0] = '1';
        act(() => hook.result.current.changeEntries(first));
        await debounce();
        const second = [...first];
        second[1] = '2';
        act(() => hook.result.current.changeEntries(second));
        await act(async () => finish(remote({ version: 1 })));
        expect(JSON.parse(localStorage.getItem(key(7))!).dirty).toBe(true);
        await debounce();
        expect(api.progress.save).toHaveBeenLastCalledWith(42, 1, puzzle.question, second);
        expect(JSON.parse(localStorage.getItem(key(7))!).dirty).toBe(false);
    });

    it('does not resurrect a local draft when a save finishes after completion', async () => {
        let finish!: (value: PuzzleProgress) => void;
        vi.mocked(api.progress.save).mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    finish = resolve;
                })
        );
        const hook = renderHook(
            ({ completed }) =>
                usePuzzleProgress({
                    puzzle,
                    userId: 7,
                    completed,
                    metadata: meta,
                    onRestore: vi.fn(),
                }),
            { initialProps: { completed: false } }
        );
        await waitFor(() => expect(hook.result.current.ready).toBe(true));
        act(() => hook.result.current.changeEntries(blank()));
        await debounce();
        hook.rerender({ completed: true });
        await act(async () => finish(remote({ version: 1 })));
        expect(localStorage.getItem(key(7))).toBeNull();
    });

    it('detects conflicts on return and can choose the account copy', async () => {
        const old = blank();
        old[0] = '1';
        local(7, old);
        const account = blank();
        account[0] = '9';
        vi.mocked(api.progress.get).mockResolvedValue(remote({ version: 2, entries: account }));
        const hook = setup(7);
        await waitFor(() => expect(hook.result.current.conflict).not.toBeNull());
        expect(hook.result.current.initialEntries).toEqual(old);
        act(() => hook.result.current.resolveConflict(true));
        expect(hook.result.current.initialEntries).toEqual(account);
        expect(hook.result.current.generation).toBe(1);
        expect(JSON.parse(localStorage.getItem(key(7))!).entries).toEqual(account);
        expect(api.progress.save).not.toHaveBeenCalled();
    });

    it('keeps the local copy only with explicit conflict resolution', async () => {
        const values = blank();
        values[0] = '1';
        local(7, values);
        vi.mocked(api.progress.get).mockResolvedValue(remote({ version: 2, entries: blank() }));
        vi.mocked(api.progress.save).mockResolvedValue(remote({ version: 3 }));
        const hook = setup(7);
        await waitFor(() => expect(hook.result.current.conflict).not.toBeNull());
        act(() => hook.result.current.resolveConflict(false));
        await debounce();
        expect(api.progress.save).toHaveBeenCalledWith(42, 2, puzzle.question, values);
    });

    it('handles a conflict occurring during a save without overwriting the account', async () => {
        vi.mocked(api.progress.save).mockRejectedValue(new ApiError(409, 'conflict'));
        const hook = setup(7);
        await waitFor(() => expect(hook.result.current.ready).toBe(true));
        act(() => hook.result.current.changeEntries(blank()));
        await debounce();
        expect(hook.result.current.conflict).not.toBeNull();
        expect(JSON.parse(localStorage.getItem(key(7))!).dirty).toBe(true);
    });

    it('does not leak local progress between accounts or guests', async () => {
        const values = blank();
        values[0] = '8';
        local(7, values);
        local('guest', values);
        const hook = setup(8);
        await waitFor(() => expect(hook.result.current.ready).toBe(true));
        expect(hook.result.current.initialEntries).toBeNull();
    });

    it('ignores corrupted drafts and drafts for edited puzzles', async () => {
        local('guest', blank(), { question: 'old puzzle' });
        const first = setup();
        await waitFor(() => expect(first.result.current.ready).toBe(true));
        expect(first.result.current.initialEntries).toBeNull();
        first.unmount();
        localStorage.setItem(key(), '{bad json');
        const second = setup();
        await waitFor(() => expect(second.result.current.ready).toBe(true));
        expect(second.result.current.initialEntries).toBeNull();
    });

    it('clears completed local drafts and never uploads them', async () => {
        local(7);
        const hook = setup(7, true);
        await waitFor(() => expect(hook.result.current.ready).toBe(true));
        expect(localStorage.getItem(key(7))).toBeNull();
        expect(api.progress.get).not.toHaveBeenCalled();
        expect(api.progress.save).not.toHaveBeenCalled();
    });

    it('does not overwrite remote completion with an offline draft', async () => {
        local(7);
        vi.mocked(api.progress.get).mockResolvedValue(remote({ version: 2, completed: true }));
        const hook = setup(7);
        await waitFor(() => expect(hook.result.current.conflict?.completed).toBe(true));
        act(() => hook.result.current.resolveConflict(false));
        expect(api.progress.save).not.toHaveBeenCalled();
    });

    it('keeps playing and reports failure when browser storage is blocked', async () => {
        const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
            throw new Error('blocked');
        });
        const hook = setup();
        await waitFor(() => expect(hook.result.current.ready).toBe(true));
        act(() => hook.result.current.changeEntries(blank()));
        expect(hook.result.current.status).toContain('Unable to save');
        spy.mockRestore();
    });

    it.each([
        [['', '1'], true],
        [['0', '1'], true],
        [['1', '1'], false],
        [['-1', ''], false],
        [['2', ''], false],
        [['01', ''], false],
        [[0, ''], false],
        [[''], false],
    ])('validates match draft %j as %s', (entries, valid) => {
        const match = {
            ...puzzle,
            puzzle_type: 'match',
            question: JSON.stringify({ left: ['A', 'B'], right: ['C', 'D'] }),
        };
        expect(validEntries(match, entries)).toBe(valid);
    });

    it('isolates account match drafts from other accounts and guests without calling the API', async () => {
        const match = {
            ...puzzle,
            puzzle_type: 'match',
            question: JSON.stringify({ left: ['A', 'B'], right: ['C', 'D'] }),
        };
        function mount(userId: number | null) {
            return renderHook(() =>
                usePuzzleProgress({
                    puzzle: match,
                    userId,
                    completed: false,
                    metadata: meta,
                    onRestore: vi.fn(),
                })
            );
        }
        const first = mount(7);
        await waitFor(() => expect(first.result.current.ready).toBe(true));
        act(() => first.result.current.changeEntries(['1', '']));
        first.unmount();
        for (const owner of [null, 8, 7]) {
            const next = mount(owner);
            await waitFor(() => expect(next.result.current.ready).toBe(true));
            expect(next.result.current.initialEntries).toEqual(owner === 7 ? ['1', ''] : null);
            next.unmount();
        }
        expect(api.progress.get).not.toHaveBeenCalled();
        expect(api.progress.save).not.toHaveBeenCalled();
    });

    it('validates restored grids and codeword givens', () => {
        expect(validEntries(puzzle, ['9'])).toBe(false);
        const given = { ...puzzle, question: JSON.stringify({ grid: '1' + '0'.repeat(80) }) };
        expect(validEntries(given, blank())).toBe(false);
        const crossword = {
            ...puzzle,
            puzzle_type: 'crossword',
            question: JSON.stringify({ layout: ['.#'] }),
        };
        expect(validEntries(crossword, ['A', ''])).toBe(true);
        expect(validEntries(crossword, ['A', 'B'])).toBe(false);
        const codeword = {
            ...puzzle,
            puzzle_type: 'codeword',
            question: JSON.stringify({ cells: [[1, 2]], givens: { 1: 'A' } }),
        };
        expect(validEntries(codeword, { 1: 'A', 2: 'B' })).toBe(true);
        expect(validEntries(codeword, { 1: 'B', 2: 'B' })).toBe(false);
    });
});
