'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';

interface Props {
    question: string;
    answer: string;
    onChange: (question: string, answer: string) => void;
}

function parseInitial(question: string, answer: string) {
    try {
        const data = JSON.parse(question) as { prompt?: string; size: number; clues?: string[] };
        const size = data.size;
        const words = Array.from({ length: size }, (_, i) =>
            answer.slice(i * size, (i + 1) * size)
        );
        return {
            prompt: data.prompt ?? '',
            size,
            words,
            clues: Array.from({ length: size }, (_, i) => data.clues?.[i] ?? ''),
        };
    } catch {
        return {
            prompt: 'Each row reads the same as the column with its number. Fill the square.',
            size: 4,
            words: ['', '', '', ''],
            clues: ['', '', '', ''],
        };
    }
}

export default function WordSquareBuilder({ question, answer, onChange }: Props) {
    const [initial] = useState(() => parseInitial(question, answer));
    const [prompt, setPrompt] = useState(initial.prompt);
    const [size, setSize] = useState(initial.size);
    const [words, setWords] = useState<string[]>(initial.words);
    const [clues, setClues] = useState<string[]>(initial.clues);
    const [startingWord, setStartingWord] = useState('');
    const [busy, setBusy] = useState(false);
    const [candidates, setCandidates] = useState<string[][]>([]);
    const [message, setMessage] = useState('');
    const requestId = useRef(0);

    useEffect(
        () => () => {
            requestId.current += 1;
        },
        []
    );

    async function generate(preserveRows: boolean) {
        const id = ++requestId.current;
        setBusy(true);
        setCandidates([]);
        setMessage('Searching for word squares…');
        try {
            const result = await api.admin.generateWordSquares(
                size,
                startingWord,
                preserveRows ? words.slice(0, size) : []
            );
            if (id !== requestId.current) return;
            setCandidates(result.candidates);
            setMessage(
                result.candidates.length
                    ? `${result.candidates.length} candidates found. Review the words, then choose a square.${result.truncated ? ' Search limit reached; more may exist.' : ''}`
                    : `No candidates found${result.truncated ? ' before the search limit' : ' in the generator vocabulary'}. Try another starting word or fewer existing letters.`
            );
        } catch (error) {
            if (id === requestId.current)
                setMessage(
                    error instanceof Error ? error.message : 'Generation failed. Try again.'
                );
        } finally {
            if (id === requestId.current) setBusy(false);
        }
    }

    function applyCandidate(candidate: string[]) {
        setClues(candidate.map((word, i) => (word === words[i] ? (clues[i] ?? '') : '')));
        setWords(candidate);
        setCandidates([]);
        setMessage('Square applied. Add or review each clue before saving.');
    }

    useEffect(() => {
        onChange(
            JSON.stringify({ prompt, size, clues: clues.slice(0, size) }),
            words.slice(0, size).join('')
        );
    }, [prompt, size, words, clues, onChange]);

    const rows = Array.from({ length: size }, (_, i) => words[i] ?? '');
    const mismatches = rows.flatMap((row, r) =>
        [...row].flatMap((ch, c) => (c > r && rows[c]?.[r] && rows[c][r] !== ch ? [[r, c]] : []))
    );

    const setAt = (list: string[], i: number, value: string) =>
        Array.from({ length: Math.max(list.length, i + 1) }, (_, k) =>
            k === i ? value : (list[k] ?? '')
        );

    return (
        <fieldset
            disabled={busy}
            data-testid="word-square-builder"
            style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                border: 0,
                padding: 0,
                margin: 0,
                minWidth: 0,
            }}
        >
            <label>
                Prompt
                <input
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    data-testid="word-square-prompt"
                    style={{ width: '100%' }}
                />
            </label>
            <label>
                Size{' '}
                <select
                    value={size}
                    onChange={(e) => {
                        setSize(Number(e.target.value));
                        setStartingWord('');
                        setCandidates([]);
                        setMessage('');
                    }}
                    data-testid="word-square-size"
                >
                    {[3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                            {n} × {n}
                        </option>
                    ))}
                </select>
            </label>
            <label>
                Optional starting word
                <input
                    value={startingWord}
                    maxLength={size}
                    onChange={(e) => {
                        setStartingWord(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''));
                        setCandidates([]);
                        setMessage('');
                    }}
                    data-testid="word-square-starting-word"
                    placeholder={`${size} letters`}
                />
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
                <button
                    type="button"
                    onClick={() => generate(false)}
                    data-testid="word-square-generate"
                >
                    {busy ? 'Searching…' : 'Generate square'}
                </button>
                <button
                    type="button"
                    onClick={() => generate(true)}
                    data-testid="word-square-complete"
                >
                    Suggest completions
                </button>
            </div>
            <p className="muted" style={{ margin: 0 }}>
                Generate replaces rows only after you choose a candidate. Suggest completions keeps
                existing words and partial row prefixes. Changed words have their clues cleared.
                Vocabulary is frequency-filtered, not editorially curated; review every word.
            </p>
            <div role="status" aria-live="polite">
                {message}
            </div>
            {candidates.map((candidate, i) => (
                <div key={candidate.join(',')} data-testid={`word-square-candidate-${i}`}>
                    <pre style={{ margin: '4px 0' }}>
                        {candidate.map((word) => word.split('').join(' ')).join('\n')}
                    </pre>
                    <button type="button" onClick={() => applyCandidate(candidate)}>
                        Use square {i + 1}
                    </button>
                </div>
            ))}
            {rows.map((_, i) => (
                <div key={i} style={{ display: 'flex', gap: 8 }}>
                    <span style={{ minWidth: 18 }}>{i + 1}.</span>
                    <input
                        value={words[i] ?? ''}
                        onChange={(e) => {
                            setCandidates([]);
                            setMessage('');
                            setWords((cur) =>
                                setAt(
                                    cur,
                                    i,
                                    e.target.value
                                        .toUpperCase()
                                        .replace(/[^A-Z]/g, '')
                                        .slice(0, size)
                                )
                            );
                        }}
                        data-testid={`word-square-word-${i + 1}`}
                        aria-label={`Word ${i + 1}`}
                        placeholder={`${size} letters`}
                        style={{ width: 110, fontFamily: 'monospace', textTransform: 'uppercase' }}
                    />
                    <input
                        value={clues[i] ?? ''}
                        onChange={(e) => setClues((cur) => setAt(cur, i, e.target.value))}
                        data-testid={`word-square-clue-input-${i + 1}`}
                        aria-label={`Clue ${i + 1}`}
                        placeholder="Clue"
                        style={{ flex: 1 }}
                    />
                </div>
            ))}
            <div className="muted" style={{ fontSize: '0.9em' }} data-testid="word-square-status">
                {mismatches.length
                    ? `Not a word square yet: letter ${mismatches[0][1] + 1} of word ${mismatches[0][0] + 1} must equal letter ${mismatches[0][0] + 1} of word ${mismatches[0][1] + 1}.`
                    : 'Word N must read the same down as across: letter M of word N equals letter N of word M. The server checks every word is a real word on save.'}
            </div>
        </fieldset>
    );
}
