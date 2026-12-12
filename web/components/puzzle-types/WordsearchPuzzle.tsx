'use client';

import { useRef, useState } from 'react';
import { Puzzle } from '@/lib/api';
import {
    findWordInGrid,
    parseWordsearchQuestion,
    wordLocation,
    wordsearchAnswers,
    wordsearchPath,
    type WordCell,
} from '@/lib/wordsearch';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    loading: boolean;
}

export default function WordsearchPuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const data = parseWordsearchQuestion(puzzle.question);
    const [guesses, setGuesses] = useState<string[]>(() => Array(data.inputCount).fill(''));
    const [paths, setPaths] = useState<Record<number, WordCell[]>>({});
    const [start, setStart] = useState<WordCell | null>(null);
    const [status, setStatus] = useState('');
    const entered = guesses.filter((guess) => guess.trim()).length;
    const grid = data.grid;
    const highlighted = new Set(
        guesses.flatMap((guess, index) =>
            (paths[index] ?? (grid ? findWordInGrid(grid, guess) : null) ?? []).map(
                ({ r, c }) => `${r},${c}`
            )
        )
    );

    function handleGuessChange(index: number, value: string) {
        const upper = value.replace(/[^a-zA-Z]/g, '').toUpperCase();
        setGuesses((prev) => prev.map((guess, i) => (i === index ? upper : guess)));
        setPaths((previous) => {
            const next = { ...previous };
            delete next[index];
            return next;
        });
        setStatus('');
    }

    function selectCell(cell: WordCell) {
        if (!grid || solved || loading) return;
        if (!start) {
            setStart(cell);
            setStatus('Now tap the last letter.');
            return;
        }
        setStart(null);
        if (start.r === cell.r && start.c === cell.c) {
            setStatus('Selection cleared.');
            return;
        }
        const path = wordsearchPath(grid, start, cell);
        if (!path) {
            setStatus('Choose two letters in the same row, column, or diagonal.');
            return;
        }
        const next = guesses.findIndex((guess) => !guess);
        const word = path.map(({ r, c }) => grid[r][c]).join('');
        if (guesses.includes(word)) {
            setStatus(`${word} is already entered.`);
            return;
        }
        if (next === -1) {
            setStatus('Clear an answer field to enter another word.');
            return;
        }
        setGuesses((previous) => previous.map((guess, index) => (index === next ? word : guess)));
        setPaths((previous) => ({ ...previous, [next]: path }));
        setStatus(`${word} added.`);
    }

    function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (loading || entered !== guesses.length) return;
        onSubmit(guesses.map((guess) => guess.trim()).join(' '));
    }

    return (
        <div className="wordsearch-layout sage-wordsearch-layout">
            <div className="wordsearch-board" data-testid="puzzle-question">
                <div className="sage-between sage-wordsearch-heading">
                    <strong className="sage-solved">
                        {data.isCountFormat
                            ? `Find ${data.inputCount} ${data.inputCount === 1 ? 'word' : 'words'}`
                            : data.findLine}
                    </strong>
                    {data.themeLine && (
                        <span className="sage-caption">
                            {data.themeLine.replace(/^Theme:\s*/i, '')}
                        </span>
                    )}
                </div>
                {grid ? (
                    <WordsearchGrid
                        grid={grid}
                        highlighted={highlighted}
                        start={start}
                        onChoose={selectCell}
                        disabled={solved || loading}
                    />
                ) : (
                    <pre>{data.gridText}</pre>
                )}
                {grid && !solved && (
                    <p className="sage-board-status" role="status">
                        {status || 'Tap the first and last letters in spelling order.'}
                    </p>
                )}
            </div>
            {!solved && (
                <form onSubmit={handleSubmit} className="wordsearch-answers">
                    <div className="wordsearch-answer-list">
                        {guesses.map((guess, i) => (
                            <label key={i} className="wordsearch-answer">
                                <span>{i + 1}.</span>
                                <input
                                    type="text"
                                    aria-label={`Found word ${i + 1}`}
                                    value={guess}
                                    onChange={(event) => handleGuessChange(i, event.target.value)}
                                    placeholder="Found word..."
                                    disabled={loading}
                                    autoComplete="off"
                                    autoCorrect="off"
                                    spellCheck={false}
                                    data-testid={i === 0 ? 'answer-input' : undefined}
                                />
                            </label>
                        ))}
                    </div>
                    <div className="wordsearch-submit">
                        <span role="status" className="muted" data-testid="wordsearch-progress">
                            {entered} of {guesses.length} entered
                        </span>
                        <button
                            type="submit"
                            className="sage-primary sage-full sage-puzzle-submit"
                            disabled={loading || entered !== guesses.length}
                            data-testid="submit-btn"
                        >
                            {loading ? 'Checking…' : 'Check words'}
                            <span aria-hidden="true">→</span>
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}

function WordsearchGrid({
    grid,
    highlighted = new Set<string>(),
    selected = false,
    start,
    onChoose,
    disabled,
}: {
    grid: string[][];
    highlighted?: Set<string>;
    selected?: boolean;
    start?: WordCell | null;
    onChoose?: (cell: WordCell) => void;
    disabled?: boolean;
}) {
    const controls = useRef<(HTMLButtonElement | null)[]>([]);
    const [focusIndex, setFocusIndex] = useState(0);
    const columns = grid[0].length;

    function moveFocus(event: React.KeyboardEvent, r: number, c: number) {
        const delta: Record<string, [number, number]> = {
            ArrowUp: [-1, 0],
            ArrowDown: [1, 0],
            ArrowLeft: [0, -1],
            ArrowRight: [0, 1],
        };
        const direction = delta[event.key];
        if (!direction) return;
        event.preventDefault();
        const row = r + direction[0];
        const column = c + direction[1];
        if (row >= 0 && row < grid.length && column >= 0 && column < columns)
            controls.current[row * columns + column]?.focus();
    }

    return (
        <div className="wordsearch-grid-scroll">
            <table
                className={`wordsearch-grid${onChoose ? ' sage-wordsearch-play' : ''}`}
                aria-label="Wordsearch grid"
                data-selected={selected}
                style={
                    onChoose ? ({ '--wordsearch-cols': columns } as React.CSSProperties) : undefined
                }
            >
                <tbody>
                    {grid.map((row, r) => (
                        <tr key={r}>
                            {row.map((letter, c) => (
                                <td
                                    key={c}
                                    aria-label={
                                        onChoose
                                            ? undefined
                                            : `Row ${r + 1} column ${c + 1}: ${letter}`
                                    }
                                    data-highlighted={highlighted.has(`${r},${c}`)}
                                >
                                    {onChoose ? (
                                        <button
                                            type="button"
                                            disabled={disabled}
                                            aria-label={`Row ${r + 1} column ${c + 1}: ${letter}`}
                                            aria-pressed={start?.r === r && start?.c === c}
                                            tabIndex={focusIndex === r * columns + c ? 0 : -1}
                                            ref={(element) => {
                                                controls.current[r * columns + c] = element;
                                            }}
                                            onFocus={() => setFocusIndex(r * columns + c)}
                                            onClick={() => onChoose({ r, c })}
                                            onKeyDown={(event) => moveFocus(event, r, c)}
                                        >
                                            {letter}
                                        </button>
                                    ) : (
                                        <>{letter} </>
                                    )}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export function WordsearchSolution({ question, answer }: { question: string; answer: string }) {
    const { grid } = parseWordsearchQuestion(question);
    const words = wordsearchAnswers(answer);
    const [selected, setSelected] = useState<string | null>(null);
    const paths = words.map((word) => ({ word, cells: grid ? findWordInGrid(grid, word) : null }));
    const highlighted = new Set(
        paths
            .filter(({ word }) => selected === null || word === selected)
            .flatMap(({ cells }) => cells?.map(({ r, c }) => `${r},${c}`) ?? [])
    );
    return (
        <div className="wordsearch-layout" style={{ marginTop: 12 }}>
            {grid && (
                <WordsearchGrid
                    grid={grid}
                    highlighted={highlighted}
                    selected={selected !== null}
                />
            )}
            <div>
                <p className="muted">
                    Select a word to isolate its path; select it again to show all words.
                </p>
                {paths.map(({ word, cells }) => (
                    <button
                        key={word}
                        className="action-btn wordsearch-word"
                        aria-pressed={selected === word}
                        onClick={() => setSelected(selected === word ? null : word)}
                    >
                        <strong>{word}</strong>
                        <span className="muted" style={{ display: 'block' }}>
                            {wordLocation(cells)}
                        </span>
                    </button>
                ))}
                <div role="status" className="muted">
                    {selected
                        ? `${selected}: ${wordLocation(paths.find(({ word }) => word === selected)?.cells ?? null)}`
                        : 'Showing all word locations.'}
                </div>
            </div>
        </div>
    );
}
