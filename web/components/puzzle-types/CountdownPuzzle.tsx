'use client';

import { useState } from 'react';
import { Puzzle } from '@/lib/api';
import { parseQuestion } from './parseQuestion';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    onHint: () => Promise<boolean>;
    hint?: string | null;
    loading: boolean;
}
interface CountdownData {
    prompt: string;
    target: number;
    numbers: number[];
    operators: string[];
}

const DISPLAY_TO_EVAL: Record<string, string> = { '×': '*', '÷': '/' };

function evalExpression(tokens: string[]): number | null {
    const expr = tokens.map((t) => DISPLAY_TO_EVAL[t] ?? t).join(' ');
    if (!/^[\d\s+\-*/().]+$/.test(expr)) return null;
    try {
        // eslint-disable-next-line no-new-func
        const result = new Function(`"use strict"; return (${expr})`)() as number;
        return typeof result === 'number' && isFinite(result) ? result : null;
    } catch {
        return null;
    }
}

export default function CountdownPuzzle({
    puzzle,
    solved,
    onSubmit,
    onHint,
    hint,
    loading,
}: Props) {
    const data = parseQuestion<CountdownData>(puzzle.question);
    const [tiles, setTiles] = useState<{ token: string; numberIndex?: number }[]>([]);
    const tokens = tiles.map((tile) => tile.token);
    const usedNumbers = new Set(tiles.map((tile) => tile.numberIndex));
    const [totalPurchased, setTotalPurchased] = useState(false);
    const showTotal = totalPurchased || !!hint;

    if (!data)
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );

    function addNumber(number: number, index: number) {
        if (usedNumbers.has(index)) return;
        setTiles((previous) => [...previous, { token: String(number), numberIndex: index }]);
    }

    function addOperator(op: string) {
        setTiles((previous) => [...previous, { token: op }]);
    }

    function backspace() {
        setTiles((previous) => previous.slice(0, -1));
    }

    function clear() {
        setTiles([]);
    }

    function handleSubmit() {
        const result = evalExpression(tokens);
        if (result === null) return;
        onSubmit(JSON.stringify(tokens));
    }

    const result = tokens.length > 0 ? evalExpression(tokens) : null;

    return (
        <div className="sage-play-stack">
            <div className="sage-puzzle-prompt" data-testid="puzzle-question">
                {data.prompt}
            </div>
            <div className="sage-panel sage-play-stack sage-countdown-display">
                <div className="sage-between">
                    <span>Target</span>
                    <strong data-testid="target-number">{data.target}</strong>
                </div>
                {!solved && (
                    <div
                        className="sage-between sage-expression"
                        data-testid="expression-display"
                        aria-live="polite"
                    >
                        <span>
                            {tokens.length
                                ? tokens.join(' ')
                                : 'Tap tiles to build your expression'}
                        </span>
                        {showTotal && result !== null && (
                            <strong data-testid="expression-result">= {result}</strong>
                        )}
                    </div>
                )}
            </div>
            <div className="sage-tile-row" role="group" aria-label="Numbers">
                {data.numbers.map((number, index) => (
                    <button
                        key={index}
                        type="button"
                        className="sage-secondary"
                        data-testid={`number-tile-${index}`}
                        onClick={() => addNumber(number, index)}
                        disabled={solved || loading || usedNumbers.has(index)}
                    >
                        {number}
                    </button>
                ))}
            </div>
            <div className="sage-tile-row" role="group" aria-label="Operators">
                {data.operators.map((op, index) => (
                    <button
                        key={index}
                        type="button"
                        className="sage-secondary"
                        data-testid={`operator-tile-${index}`}
                        onClick={() => addOperator(op)}
                        disabled={solved || loading}
                    >
                        {op}
                    </button>
                ))}
                {['(', ')'].map((bracket) => (
                    <button
                        key={bracket}
                        type="button"
                        className="sage-secondary"
                        data-testid={`bracket-tile-${bracket}`}
                        onClick={() => addOperator(bracket)}
                        disabled={solved || loading}
                    >
                        {bracket}
                    </button>
                ))}
            </div>
            {!solved && (
                <>
                    <div className="sage-actions">
                        <button
                            type="button"
                            className="sage-secondary"
                            onClick={backspace}
                            disabled={loading || !tokens.length}
                        >
                            Undo
                        </button>
                        <button
                            type="button"
                            className="sage-secondary"
                            onClick={clear}
                            disabled={loading || !tokens.length}
                        >
                            Clear
                        </button>
                        <button
                            type="button"
                            className="sage-primary"
                            onClick={handleSubmit}
                            disabled={loading || result === null}
                            data-testid="submit-btn"
                        >
                            {loading ? 'Checking…' : 'Check expression'}
                        </button>
                    </div>
                    {!showTotal && (
                        <button
                            type="button"
                            className="sage-quiet"
                            disabled={loading}
                            data-testid="show-total-btn"
                            onClick={async () => {
                                if (await onHint()) setTotalPurchased(true);
                            }}
                        >
                            Show total (-10 pts)
                        </button>
                    )}
                </>
            )}
        </div>
    );
}
