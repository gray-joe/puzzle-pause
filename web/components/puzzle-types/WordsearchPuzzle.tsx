'use client';

import { useState } from 'react';
import { Puzzle } from '@/lib/api';
import {
    findWordInGrid,
    parseWordsearchQuestion,
    wordLocation,
    wordsearchAnswers,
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
    const entered = guesses.filter((guess) => guess.trim()).length;

    function handleGuessChange(index: number, value: string) {
        const upper = value.replace(/[^a-zA-Z]/g, '').toUpperCase();
        setGuesses((prev) => prev.map((guess, i) => (i === index ? upper : guess)));
    }

    function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (loading || entered !== guesses.length) return;
        onSubmit(guesses.map((guess) => guess.trim()).join(' '));
    }

    return (
        <div className="wordsearch-layout">
            <div className="wordsearch-board" data-testid="puzzle-question">
                {data.grid ? <WordsearchGrid grid={data.grid} /> : <pre>{data.gridText}</pre>}
                <div style={{ marginTop: 8, color: 'var(--teal)' }}>
                    {data.isCountFormat
                        ? `Find ${data.inputCount} ${data.inputCount === 1 ? 'word' : 'words'}`
                        : data.findLine}
                </div>
                {data.themeLine && <div className="muted">{data.themeLine}</div>}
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
                            className="action-btn"
                            disabled={loading || entered !== guesses.length}
                            data-testid="submit-btn"
                        >
                            <span className="gt">&gt;</span>
                            {loading ? 'Checking...' : 'Submit'}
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
}: {
    grid: string[][];
    highlighted?: Set<string>;
    selected?: boolean;
}) {
    return (
        <div className="wordsearch-grid-scroll">
            <table
                className="wordsearch-grid"
                aria-label="Wordsearch grid"
                data-selected={selected}
            >
                <tbody>
                    {grid.map((row, r) => (
                        <tr key={r}>
                            {row.map((letter, c) => (
                                <td
                                    key={c}
                                    aria-label={`Row ${r + 1} column ${c + 1}: ${letter}`}
                                    data-highlighted={highlighted.has(`${r},${c}`)}
                                >
                                    {letter}{' '}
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
