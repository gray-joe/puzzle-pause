'use client';

import { useEffect, useMemo, useState } from 'react';
import { countSudokuSolutions, generateSudoku } from '@/lib/sudoku';

interface Props {
    question: string;
    answer: string;
    onChange: (question: string, answer: string) => void;
}

const DEFAULT_PROMPT = 'Fill every row, column and 3x3 box with 1-9.';

function parseInitial(question: string, answer: string) {
    try {
        const data = JSON.parse(question) as { prompt?: string; grid?: string };
        const grid = data.grid ?? '';
        if (!/^[0-9]{81}$/.test(grid) || !/^[1-9]{81}$/.test(answer)) throw new Error();
        return {
            prompt: data.prompt ?? DEFAULT_PROMPT,
            digits: answer.split(''),
            givens: grid.split('').map((ch) => ch !== '0'),
        };
    } catch {
        return {
            prompt: DEFAULT_PROMPT,
            digits: Array(81).fill(''),
            givens: Array(81).fill(false),
        };
    }
}

export default function SudokuBuilder({ question, answer, onChange }: Props) {
    const [initial] = useState(() => parseInitial(question, answer));
    const [prompt, setPrompt] = useState(initial.prompt);
    const [digits, setDigits] = useState<string[]>(initial.digits);
    const [givens, setGivens] = useState<boolean[]>(initial.givens);
    const [mode, setMode] = useState<'digits' | 'givens'>('digits');
    const [targetClues, setTargetClues] = useState(36);

    const validity = useMemo(() => {
        if (digits.some((digit) => !digit))
            return 'Complete the solution or generate a puzzle to get started.';
        if (countSudokuSolutions(digits.join('')) !== 1) {
            return 'Invalid solution: every row, column and 3x3 box must contain 1–9 exactly once.';
        }
        const grid = digits.map((digit, i) => (givens[i] ? digit : '0')).join('');
        return countSudokuSolutions(grid) === 1
            ? 'Valid puzzle: exactly one solution.'
            : 'Multiple solutions: select more givens before saving.';
    }, [digits, givens]);

    function generate() {
        if (
            digits.some(Boolean) &&
            !window.confirm('Replace the current solution and givens with a new puzzle?')
        )
            return;
        const puzzle = generateSudoku(targetClues);
        setDigits([...puzzle.answer]);
        setGivens([...puzzle.grid].map((digit) => digit !== '0'));
    }

    // Blanks save as '0' so the server reports an incomplete solution rather than a short one.
    useEffect(() => {
        onChange(
            JSON.stringify({
                prompt,
                grid: digits.map((d, i) => (givens[i] && d ? d : '0')).join(''),
            }),
            digits.map((d) => d || '0').join('')
        );
    }, [prompt, digits, givens, onChange]);

    const empty = digits.filter((d) => !d).length;
    const givenCount = givens.filter((g, i) => g && digits[i]).length;

    function setDigit(i: number, value: string) {
        const digit = value
            .replace(digits[i], '')
            .replace(/[^1-9]/g, '')
            .slice(-1);
        setDigits((cur) => cur.map((d, k) => (k === i ? digit : d)));
    }

    return (
        <div
            data-testid="sudoku-builder"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
            <label>
                Prompt
                <input
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    data-testid="sudoku-prompt"
                    style={{ width: '100%' }}
                />
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <label>
                    Clue count{' '}
                    <select
                        value={targetClues}
                        onChange={(e) => setTargetClues(Number(e.target.value))}
                    >
                        <option value={44}>More clues (44)</option>
                        <option value={36}>Standard (36)</option>
                        <option value={28}>Fewer clues (28)</option>
                    </select>
                </label>
                <button type="button" onClick={generate} data-testid="sudoku-generate">
                    Generate puzzle
                </button>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: '0.9em' }}>
                Generates a solution and givens with exactly one solution. Clue counts are targets,
                not difficulty ratings; more clues may be kept to preserve uniqueness. Green cells
                are givens shown to the player. You can still edit the solution and choose givens
                below.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
                {(['digits', 'givens'] as const).map((m) => (
                    <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        data-testid={`sudoku-mode-${m}`}
                        aria-pressed={mode === m}
                        style={{ fontWeight: mode === m ? 'bold' : undefined }}
                    >
                        {m === 'digits' ? 'Type solution' : 'Choose givens'}
                    </button>
                ))}
            </div>
            <div
                data-testid="sudoku-builder-grid"
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(9, minmax(0, 1fr))',
                    width: 'min(100%, 405px)',
                    border: '2px solid var(--border)',
                }}
            >
                {digits.map((d, i) => {
                    const r = Math.floor(i / 9);
                    const c = i % 9;
                    const style: React.CSSProperties = {
                        aspectRatio: '1',
                        width: '100%',
                        minWidth: 0,
                        textAlign: 'center',
                        fontSize: '1.2em',
                        padding: 0,
                        border: '1px solid var(--border)',
                        borderRight: c % 3 === 2 && c < 8 ? '2px solid var(--border)' : undefined,
                        borderBottom: r % 3 === 2 && r < 8 ? '2px solid var(--border)' : undefined,
                        background: givens[i] ? 'rgba(78,204,163,0.2)' : 'transparent',
                        fontWeight: givens[i] ? 'bold' : undefined,
                    };
                    return mode === 'digits' ? (
                        <input
                            key={i}
                            value={d}
                            onChange={(e) => setDigit(i, e.target.value)}
                            data-testid={`sudoku-builder-cell-${i}`}
                            aria-label={`Row ${r + 1}, column ${c + 1}`}
                            inputMode="numeric"
                            autoComplete="off"
                            style={style}
                        />
                    ) : (
                        <button
                            key={i}
                            type="button"
                            onClick={() =>
                                setGivens((cur) => cur.map((g, k) => (k === i ? !g : g)))
                            }
                            data-testid={`sudoku-builder-cell-${i}`}
                            aria-label={`Row ${r + 1}, column ${c + 1}`}
                            aria-pressed={givens[i]}
                            style={style}
                        >
                            {d}
                        </button>
                    );
                })}
            </div>
            <div
                className="muted"
                style={{ fontSize: '0.9em' }}
                data-testid="sudoku-builder-status"
                role="status"
            >
                {givenCount} givens
                {empty > 0 ? ` · ${empty} solution cells still empty` : ''}. {validity} The server
                also checks validity on save.
            </div>
        </div>
    );
}
