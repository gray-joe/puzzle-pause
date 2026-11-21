'use client';

import { useEffect, useState } from 'react';
import {
    NumberSquareData,
    NumberSquareLayout,
    Op,
    OP_SYMBOLS,
} from '@/components/puzzle-types/NumberSquarePuzzle';

interface Props {
    question: string;
    answer: string;
    onChange: (question: string, answer: string) => void;
}

const DEFAULT_OPS: Op[][] = [
    ['+', '+'],
    ['+', '+'],
    ['+', '+'],
];

function parseInitial(question: string, answer: string) {
    try {
        const data = JSON.parse(question) as NumberSquareData;
        if (data.cells.length !== 9) throw new Error();
        return {
            prompt: data.prompt ?? '',
            numbers: answer.split(',').map((n) => n.trim()),
            givens: data.cells.map((c) => c !== null),
            rowOps: data.row_ops,
            colOps: data.col_ops,
        };
    } catch {
        return {
            prompt: 'Fill in the blanks so every row and column equals its total.',
            numbers: Array(9).fill(''),
            givens: Array(9).fill(false),
            rowOps: DEFAULT_OPS,
            colOps: DEFAULT_OPS,
        };
    }
}

// Same precedence as the server: × and ÷ before + and −. null if not a whole number.
function evaluate(numbers: number[], ops: Op[]): number | null {
    const terms = [numbers[0]];
    const signs = [1];
    for (let i = 0; i < 2; i++) {
        const n = numbers[i + 1];
        const op = ops[i];
        if (op === '+' || op === '-') {
            terms.push(n);
            signs.push(op === '+' ? 1 : -1);
        } else if (op === '*') terms[terms.length - 1] *= n;
        else if (n === 0) return null;
        else terms[terms.length - 1] /= n;
    }
    const total = terms.reduce((sum, t, i) => sum + signs[i] * t, 0);
    return Number.isInteger(total) ? total : null;
}

export default function NumberSquareBuilder({ question, answer, onChange }: Props) {
    const [initial] = useState(() => parseInitial(question, answer));
    const [prompt, setPrompt] = useState(initial.prompt);
    const [numbers, setNumbers] = useState<string[]>(initial.numbers);
    const [givens, setGivens] = useState<boolean[]>(initial.givens);
    const [rowOps, setRowOps] = useState<Op[][]>(initial.rowOps);
    const [colOps, setColOps] = useState<Op[][]>(initial.colOps);

    const filled = numbers.every((n) => n !== '');
    const values = numbers.map(Number);
    const rowResults = [0, 1, 2].map((r) =>
        filled ? evaluate(values.slice(r * 3, r * 3 + 3), rowOps[r]) : null
    );
    const colResults = [0, 1, 2].map((c) =>
        filled ? evaluate([values[c], values[c + 3], values[c + 6]], colOps[c]) : null
    );
    const results = [...rowResults, ...colResults];
    const invalid = filled && results.some((r) => r === null);

    useEffect(() => {
        onChange(
            JSON.stringify({
                prompt,
                cells: numbers.map((n, i) => (givens[i] && n !== '' ? Number(n) : null)),
                row_ops: rowOps,
                col_ops: colOps,
                row_results: rowResults.map((r) => r ?? 0),
                col_results: colResults.map((r) => r ?? 0),
            }),
            numbers.join(',')
        );
        // results are derived from numbers/ops on every render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [prompt, numbers, givens, rowOps, colOps, onChange]);

    function setOp(kind: 'row' | 'col', line: number, slot: number, op: Op) {
        const update = (cur: Op[][]) =>
            cur.map((pair, l) => pair.map((o, s) => (l === line && s === slot ? op : o)));
        if (kind === 'row') setRowOps(update);
        else setColOps(update);
    }

    return (
        <div
            data-testid="number-square-builder"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
            <label>
                Prompt
                <input
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    data-testid="number-square-prompt"
                    style={{ width: '100%' }}
                />
            </label>
            <NumberSquareLayout
                testId="number-square-builder-grid"
                rowOps={rowOps}
                colOps={colOps}
                rowResults={rowResults.map((r) => r ?? '?')}
                colResults={colResults.map((r) => r ?? '?')}
                renderCell={(i) => (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <input
                            value={numbers[i]}
                            onChange={(e) =>
                                setNumbers((cur) =>
                                    cur.map((n, k) =>
                                        k === i ? e.target.value.replace(/\D/g, '').slice(0, 2) : n
                                    )
                                )
                            }
                            inputMode="numeric"
                            autoComplete="off"
                            aria-label={`Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}`}
                            data-testid={`number-square-builder-cell-${i}`}
                            style={{
                                width: '100%',
                                minWidth: 0,
                                textAlign: 'center',
                                fontSize: 'inherit',
                                background: givens[i] ? 'rgba(78,204,163,0.2)' : 'transparent',
                            }}
                        />
                        <label style={{ fontSize: '0.5em' }}>
                            <input
                                type="checkbox"
                                checked={givens[i]}
                                onChange={() =>
                                    setGivens((cur) => cur.map((g, k) => (k === i ? !g : g)))
                                }
                                data-testid={`number-square-given-toggle-${i}`}
                            />{' '}
                            given
                        </label>
                    </div>
                )}
                renderOp={(kind, line, slot, op) => (
                    <select
                        value={op}
                        onChange={(e) => setOp(kind, line, slot, e.target.value as Op)}
                        aria-label={`${kind} ${line + 1} operator ${slot + 1}`}
                        data-testid={`number-square-op-${kind}-${line}-${slot}`}
                        style={{ fontSize: '0.8em' }}
                    >
                        {(Object.keys(OP_SYMBOLS) as Op[]).map((o) => (
                            <option key={o} value={o}>
                                {OP_SYMBOLS[o]}
                            </option>
                        ))}
                    </select>
                )}
            />
            <div className="muted" style={{ fontSize: '0.9em' }} data-testid="number-square-status">
                {invalid
                    ? 'Every row and column must come to a whole number (no division by zero or remainders).'
                    : 'Enter the solution; totals are worked out for you. Tick "given" on cells to show players. × and ÷ are done before + and −. Numbers are 0–99.'}
            </div>
        </div>
    );
}
