'use client';

import { useRef, useState } from 'react';
import { AttemptResult, Puzzle } from '@/lib/api';
import { parseQuestion } from './parseQuestion';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (guess: string) => Promise<AttemptResult | undefined>;
    loading: boolean;
}

export type Op = '+' | '-' | '*' | '/';

export interface NumberSquareData {
    prompt: string;
    cells: (number | null)[];
    row_ops: Op[][];
    col_ops: Op[][];
    row_results: number[];
    col_results: number[];
}

export const OP_SYMBOLS: Record<Op, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };

interface LayoutProps {
    rowOps: Op[][];
    colOps: Op[][];
    rowResults: React.ReactNode[];
    colResults: React.ReactNode[];
    renderCell: (index: number) => React.ReactNode;
    renderOp?: (kind: 'row' | 'col', line: number, slot: number, op: Op) => React.ReactNode;
    testId: string;
    activeCell?: number;
}

const centered: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
};

/** The 7×7 board: numbers on even rows/columns, operators between, then '=' and the totals. */
export function NumberSquareLayout({
    rowOps,
    colOps,
    rowResults,
    colResults,
    renderCell,
    renderOp = (_k, _l, _s, op) => OP_SYMBOLS[op],
    testId,
    activeCell = -1,
}: LayoutProps) {
    const items: React.ReactNode[] = [];
    for (let gr = 0; gr < 7; gr++) {
        for (let gc = 0; gc < 7; gc++) {
            let content: React.ReactNode = null;
            const inBoard = gr < 5 && gc < 5;
            const evenRow = gr % 2 === 0;
            const evenCol = gc % 2 === 0;
            if (inBoard && evenRow && evenCol) content = renderCell((gr / 2) * 3 + gc / 2);
            else if (inBoard && evenRow) {
                const r = gr / 2;
                content = renderOp('row', r, (gc - 1) / 2, rowOps[r][(gc - 1) / 2]);
            } else if (inBoard && evenCol) {
                const c = gc / 2;
                content = renderOp('col', c, (gr - 1) / 2, colOps[c][(gr - 1) / 2]);
            } else if (gc === 5 && gr < 5 && evenRow) content = '=';
            else if (gr === 5 && gc < 5 && evenCol) content = '=';
            else if (gc === 6 && gr < 5 && evenRow) content = rowResults[gr / 2];
            else if (gr === 6 && gc < 5 && evenCol) content = colResults[gc / 2];
            const highlighted =
                activeCell >= 0 &&
                content !== null &&
                (gr === Math.floor(activeCell / 3) * 2 || gc === (activeCell % 3) * 2);
            items.push(
                <div
                    key={`${gr}-${gc}`}
                    style={{
                        ...centered,
                        aspectRatio: '1',
                        backgroundColor: highlighted ? 'var(--sage-tint)' : undefined,
                    }}
                >
                    {content}
                </div>
            );
        }
    }
    return (
        <div
            data-testid={testId}
            style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                width: 'min(100%, 420px)',
                margin: '16px 0',
                fontSize: '1.2em',
            }}
        >
            {items}
        </div>
    );
}

const boxStyle: React.CSSProperties = {
    width: '100%',
    height: '80%',
    minWidth: 0,
    textAlign: 'center',
    fontSize: 'inherit',
    padding: 0,
    border: '2px solid var(--border)',
    background: 'transparent',
};

export default function NumberSquarePuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const data = parseQuestion<NumberSquareData>(puzzle.question);
    const [values, setValues] = useState<string[]>(() =>
        (data?.cells ?? []).map((c) => (c === null ? '' : String(c)))
    );
    const [active, setActive] = useState(-1);
    const inputs = useRef<(HTMLInputElement | null)[]>([]);

    if (!data || data.cells?.length !== 9) {
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );
    }

    const disabled = loading || solved;
    const complete = values.every(Boolean);

    function setValue(i: number, value: string) {
        setValues((cur) => cur.map((v, k) => (k === i ? value : v)));
    }

    // Move to the nearest editable cell in a direction, skipping givens.
    function move(i: number, dr: number, dc: number) {
        let r = Math.floor(i / 3) + dr;
        let c = (i % 3) + dc;
        for (; r >= 0 && r < 3 && c >= 0 && c < 3; r += dr, c += dc) {
            if (inputs.current[r * 3 + c]) return inputs.current[r * 3 + c]?.focus();
        }
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>, i: number) {
        const dirs: Record<string, [number, number]> = {
            ArrowRight: [0, 1],
            ArrowLeft: [0, -1],
            ArrowDown: [1, 0],
            ArrowUp: [-1, 0],
        };
        if (e.key in dirs) {
            e.preventDefault();
            move(i, ...dirs[e.key]);
        }
    }

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (complete) onSubmit(values.join(','));
    }

    return (
        <>
            <div className="puzzle-prompt" data-testid="puzzle-question">
                {data.prompt}
            </div>

            <NumberSquareLayout
                testId="number-square-grid"
                activeCell={active}
                rowOps={data.row_ops}
                colOps={data.col_ops}
                rowResults={data.row_results}
                colResults={data.col_results}
                renderCell={(i) =>
                    data.cells[i] !== null ? (
                        <strong data-testid={`number-square-given-${i}`}>{data.cells[i]}</strong>
                    ) : (
                        <input
                            ref={(el) => {
                                inputs.current[i] = el;
                            }}
                            value={values[i]}
                            onChange={(e) =>
                                setValue(i, e.target.value.replace(/\D/g, '').slice(0, 2))
                            }
                            onKeyDown={(e) => handleKeyDown(e, i)}
                            onFocus={() => setActive(i)}
                            disabled={disabled}
                            inputMode="numeric"
                            autoComplete="off"
                            aria-label={`Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}`}
                            data-testid={`number-square-cell-${i}`}
                            style={{ ...boxStyle, color: 'var(--teal)' }}
                        />
                    )
                }
            />

            {!solved && (
                <form onSubmit={handleSubmit}>
                    <button
                        type="submit"
                        className="sage-primary sage-full"
                        disabled={loading || !complete}
                        data-testid="submit-btn"
                    >
                        {loading ? 'Checking...' : 'Submit'}
                    </button>
                </form>
            )}
        </>
    );
}

/** Read-only filled board for the result panel. */
export function NumberSquareSolution({ question, answer }: { question: string; answer: string }) {
    const data = parseQuestion<NumberSquareData>(question);
    if (!data) return null;
    const numbers = answer.split(',');
    return (
        <NumberSquareLayout
            testId="number-square-solution"
            rowOps={data.row_ops}
            colOps={data.col_ops}
            rowResults={data.row_results}
            colResults={data.col_results}
            renderCell={(i) => <strong style={{ color: 'var(--teal)' }}>{numbers[i]}</strong>}
        />
    );
}
