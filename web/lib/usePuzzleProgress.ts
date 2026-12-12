'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, Puzzle, ProgressEntries, PuzzleProgress } from './api';

export type ProgressMetadata = {
    opened_at: string;
    incorrect_guesses: number;
    hint: string | null;
    hint_used: number;
};
type Draft = {
    schema: 1;
    question: string;
    entries: ProgressEntries | null;
    metadata: ProgressMetadata;
    serverVersion: number | null;
    dirty: boolean;
};

const deviceOnlyTypes = ['match', 'word-ladder-v2'];
const syncedTypes = ['sudoku', 'crossword', 'codeword'];

function draftKey(puzzleId: number, userId?: number | null) {
    return `puzzle-progress:v1:${userId ?? 'guest'}:${puzzleId}`;
}

// Validate local data too: browser storage is neither trusted nor permanent.
export function validEntries(puzzle: Puzzle, entries: unknown): entries is ProgressEntries {
    if (puzzle.puzzle_type === 'word-ladder-v2') {
        const length = puzzle.question.split(',')[0].trim().length;
        return (
            Array.isArray(entries) &&
            entries.length > 0 &&
            entries.every(
                (word) => typeof word === 'string' && word.length <= length && /^[a-z]*$/.test(word)
            )
        );
    }
    try {
        const data = JSON.parse(puzzle.question);
        if (puzzle.puzzle_type === 'match') {
            return (
                Array.isArray(entries) &&
                entries.length === data.left.length &&
                entries.every(
                    (value) =>
                        typeof value === 'string' &&
                        (value === '' ||
                            (/^(0|[1-9]\d*)$/.test(value) && Number(value) < data.right.length))
                ) &&
                new Set(entries.filter((value) => value !== '')).size ===
                    entries.filter((value) => value !== '').length
            );
        }
        if (puzzle.puzzle_type === 'sudoku') {
            return (
                Array.isArray(entries) &&
                entries.length === 81 &&
                entries.every(
                    (ch, i) =>
                        typeof ch === 'string' &&
                        (data.grid[i] === '0' ? /^[1-9]?$/.test(ch) : ch === data.grid[i])
                )
            );
        }
        if (puzzle.puzzle_type === 'crossword') {
            const flat = data.layout.join('');
            return (
                Array.isArray(entries) &&
                entries.length === flat.length &&
                entries.every(
                    (ch, i) =>
                        typeof ch === 'string' &&
                        (flat[i] === '#' ? ch === '' : /^[A-Z]?$/.test(ch))
                )
            );
        }
        if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return false;
        const values = Object.values(entries);
        const codes = new Set(data.cells.flat().filter(Boolean).map(String));
        return (
            Object.entries(entries).every(
                ([code, ch]) => codes.has(code) && typeof ch === 'string' && /^[A-Z]$/.test(ch)
            ) &&
            new Set(values).size === values.length &&
            Object.entries(data.givens ?? {}).every(
                ([code, ch]) => (entries as Record<string, string>)[code] === ch
            )
        );
    } catch {
        return false;
    }
}

function readDraft(puzzle: Puzzle, key: string): Draft | null {
    try {
        const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (
            saved?.schema === 1 &&
            saved.question === puzzle.question &&
            (saved.entries === null || validEntries(puzzle, saved.entries)) &&
            saved.metadata &&
            Number.isFinite(Date.parse(saved.metadata.opened_at)) &&
            Number.isInteger(saved.metadata.incorrect_guesses) &&
            saved.metadata.incorrect_guesses >= 0 &&
            Number.isInteger(saved.metadata.hint_used) &&
            saved.metadata.hint_used >= 0 &&
            (saved.metadata.hint === null || typeof saved.metadata.hint === 'string') &&
            typeof saved.dirty === 'boolean' &&
            (saved.serverVersion === null ||
                (Number.isInteger(saved.serverVersion) && saved.serverVersion >= 0))
        )
            return saved;
    } catch {
        // Corrupt or blocked storage must not prevent playing.
    }
    return null;
}

export function hasLocalPuzzleDraft(puzzle: Puzzle, userId: number | null) {
    if (![...syncedTypes, ...deviceOnlyTypes].includes(puzzle.puzzle_type)) return false;
    const draft = readDraft(puzzle, draftKey(puzzle.id, userId));
    if (!draft?.entries) return false;
    const entries = draft.entries;
    if (draft.metadata.hint_used || draft.metadata.incorrect_guesses) return true;
    if (puzzle.puzzle_type === 'sudoku' && Array.isArray(entries)) {
        const grid = JSON.parse(puzzle.question).grid as string;
        return entries.some((value, index) => value && grid[index] === '0');
    }
    if (puzzle.puzzle_type === 'codeword') {
        const givens = JSON.parse(puzzle.question).givens ?? {};
        return Object.keys(entries).some((code) => !(code in givens));
    }
    return Object.values(entries).some(Boolean);
}

export function usePuzzleProgress({
    puzzle,
    userId,
    completed,
    metadata,
    onRestore,
}: {
    puzzle: Puzzle;
    // undefined disables persistence (e.g. admin preview); null is a guest.
    userId?: number | null;
    completed: boolean;
    metadata: ProgressMetadata;
    onRestore: (metadata: ProgressMetadata) => void;
}) {
    const enabled =
        userId !== undefined && [...syncedTypes, ...deviceOnlyTypes].includes(puzzle.puzzle_type);
    const accountSync = userId != null && syncedTypes.includes(puzzle.puzzle_type);
    const key = draftKey(puzzle.id, userId);
    const [ready, setReady] = useState(!enabled);
    const [initialEntries, setInitialEntries] = useState<ProgressEntries | null>(null);
    const [generation, setGeneration] = useState(0);
    const [status, setStatus] = useState('');
    const [conflict, setConflict] = useState<PuzzleProgress | null>(null);
    const draft = useRef<Draft | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const busy = useRef(false);
    const needsRefresh = useRef(false);
    const alive = useRef(false);
    const done = useRef(completed);
    done.current = completed;
    const latest = useRef({ metadata, onRestore });
    latest.current = { metadata, onRestore };
    const conflictRef = useRef<PuzzleProgress | null>(null);

    const persist = useCallback(() => {
        if (!draft.current || done.current || !alive.current) return false;
        try {
            localStorage.setItem(key, JSON.stringify(draft.current));
            return true;
        } catch {
            return false;
        }
    }, [key]);

    const sync = useRef<() => Promise<void>>(async () => {});
    const schedule = useCallback(() => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void sync.current(), 600);
    }, []);

    function serverMetadata(remote: PuzzleProgress): ProgressMetadata {
        return {
            opened_at: remote.opened_at
                ? /Z$|[+-]\d\d:\d\d$/.test(remote.opened_at)
                    ? remote.opened_at
                    : `${remote.opened_at}Z`
                : latest.current.metadata.opened_at,
            incorrect_guesses: remote.incorrect_guesses,
            hint: remote.hint,
            hint_used: remote.hint_used,
        };
    }

    sync.current = async () => {
        if (
            !enabled ||
            !accountSync ||
            busy.current ||
            done.current ||
            !alive.current ||
            conflictRef.current
        )
            return;
        const current = draft.current;
        if (!current || (!current.dirty && !needsRefresh.current)) return;
        busy.current = true;
        setStatus('Saving…');
        try {
            if (current.serverVersion === null || needsRefresh.current) {
                const remote = await api.progress.get(puzzle.id);
                if (!alive.current || done.current) return;
                needsRefresh.current = false;
                if (
                    remote.completed ||
                    remote.question !== puzzle.question ||
                    (current.dirty && current.serverVersion !== remote.version && remote.entries)
                ) {
                    conflictRef.current = remote;
                    setConflict(remote);
                    setStatus('Choose which progress to keep.');
                    return;
                }
                current.serverVersion = remote.version;
                current.metadata = serverMetadata(remote);
                latest.current.onRestore(current.metadata);
                if (!current.dirty) {
                    current.entries = remote.entries;
                    setInitialEntries(remote.entries);
                    setGeneration((n) => n + 1);
                    persist();
                    setStatus(
                        remote.entries
                            ? 'Progress restored from your account.'
                            : 'Progress saves automatically to your account.'
                    );
                    return;
                }
            }
            if (!current.entries) return;
            const sent = JSON.stringify(current.entries);
            const remote = await api.progress.save(
                puzzle.id,
                current.serverVersion!,
                puzzle.question,
                current.entries
            );
            if (!alive.current || done.current) return;
            current.serverVersion = remote.version;
            current.dirty = JSON.stringify(current.entries) !== sent;
            const local = persist();
            setStatus(
                current.dirty
                    ? 'Saving…'
                    : local
                      ? 'Progress saved to your account and this device.'
                      : 'Progress saved to your account.'
            );
            if (current.dirty) schedule();
        } catch (error) {
            if (!alive.current || done.current) return;
            if (error instanceof ApiError && error.status === 409) {
                try {
                    const remote = await api.progress.get(puzzle.id);
                    if (!alive.current || done.current) return;
                    conflictRef.current = remote;
                    setConflict(remote);
                    setStatus('Progress changed on another device.');
                } catch {
                    setStatus('Unable to sync. Your local copy is kept; retry when connected.');
                }
            } else {
                setStatus(
                    persist()
                        ? 'Saved on this device. Account sync unavailable; retry when connected.'
                        : 'Unable to save progress. Keep this page open and retry.'
                );
            }
        } finally {
            busy.current = false;
        }
    };

    useEffect(() => {
        if (!enabled) return;
        alive.current = true;
        let cancelled = false;
        async function load() {
            const local = readDraft(puzzle, key);
            let selected = local ?? {
                schema: 1 as const,
                question: puzzle.question,
                entries: null,
                metadata: latest.current.metadata,
                serverVersion: null,
                dirty: false,
            };
            let message = local
                ? 'Progress restored from this device.'
                : 'Progress saves automatically on this device.';
            if (accountSync && !done.current) {
                try {
                    const remote = await api.progress.get(puzzle.id);
                    if (cancelled) return;
                    const meta = serverMetadata(remote);
                    selected.metadata = meta;
                    if (
                        remote.completed ||
                        remote.question !== puzzle.question ||
                        (local?.dirty && local.serverVersion !== remote.version && remote.entries)
                    ) {
                        conflictRef.current = remote;
                        setConflict(remote);
                        message = remote.completed
                            ? 'Puzzle completed on another device. Reload to see the result.'
                            : remote.question !== puzzle.question
                              ? 'Puzzle has changed. Reload before continuing.'
                              : 'Progress changed on another device.';
                    } else if (!local?.dirty) {
                        selected = {
                            ...selected,
                            entries: remote.entries,
                            serverVersion: remote.version,
                            dirty: false,
                        };
                        message = remote.entries
                            ? 'Progress restored from your account.'
                            : 'Progress saves automatically to your account.';
                    } else {
                        selected.serverVersion = remote.version;
                    }
                } catch {
                    needsRefresh.current = true;
                    message = 'Account sync unavailable. Progress will be saved on this device.';
                }
            }
            if (cancelled) return;
            draft.current = selected;
            setInitialEntries(selected.entries);
            latest.current.onRestore(selected.metadata);
            setStatus(message);
            setReady(true);
            if (done.current) {
                try {
                    localStorage.removeItem(key);
                } catch {}
            } else {
                persist();
                if (selected.dirty) schedule();
            }
        }
        void load();
        const retry = () => void sync.current();
        const flush = () => {
            persist();
            void sync.current();
        };
        window.addEventListener('online', retry);
        window.addEventListener('pagehide', flush);
        document.addEventListener('visibilitychange', flush);
        return () => {
            cancelled = true;
            alive.current = false;
            clearTimeout(timer.current);
            window.removeEventListener('online', retry);
            window.removeEventListener('pagehide', flush);
            document.removeEventListener('visibilitychange', flush);
        };
    }, [enabled, key, puzzle.id, puzzle.question, accountSync, persist, schedule]);

    useEffect(() => {
        if (!enabled || !ready) return;
        if (completed) {
            clearTimeout(timer.current);
            draft.current = null;
            try {
                localStorage.removeItem(key);
            } catch {}
        } else if (draft.current) {
            draft.current.metadata = metadata;
            persist();
        }
    }, [
        completed,
        enabled,
        ready,
        key,
        metadata.opened_at,
        metadata.incorrect_guesses,
        metadata.hint,
        metadata.hint_used,
        persist,
    ]);

    function changeEntries(entries: ProgressEntries) {
        if (!draft.current || done.current) return;
        draft.current.entries = entries;
        draft.current.metadata = latest.current.metadata;
        draft.current.dirty = true;
        const local = persist();
        setStatus(
            !accountSync
                ? local
                    ? 'Progress saved on this device.'
                    : 'Unable to save progress. Keep this page open.'
                : local
                  ? 'Saved on this device. Syncing…'
                  : 'Saving to your account…'
        );
        schedule();
    }

    function resolveConflict(useServer: boolean) {
        const remote = conflictRef.current;
        if (!remote || !draft.current || remote.completed || remote.question !== puzzle.question)
            return;
        if (useServer) {
            draft.current.entries = remote.entries;
            draft.current.metadata = serverMetadata(remote);
            draft.current.dirty = false;
            setInitialEntries(remote.entries);
            latest.current.onRestore(draft.current.metadata);
            setGeneration((n) => n + 1);
        } else {
            draft.current.dirty = true;
        }
        draft.current.serverVersion = remote.version;
        conflictRef.current = null;
        setConflict(null);
        persist();
        setStatus(
            useServer ? 'Progress restored from your account.' : 'Saving this device’s progress…'
        );
        if (!useServer) schedule();
    }

    return {
        enabled,
        ready,
        initialEntries,
        generation,
        changeEntries,
        status,
        conflict,
        resolveConflict,
        retry: () => void sync.current(),
    };
}
