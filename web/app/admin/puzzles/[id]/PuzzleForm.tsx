'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api, AdminPuzzle } from '@/lib/api';
import ChoiceBuilder from './ChoiceBuilder';
import ClueRevealBuilder from './ClueRevealBuilder';
import ConnectionsBuilder from './ConnectionsBuilder';
import CountdownBuilder from './CountdownBuilder';
import MatchBuilder from './MatchBuilder';
import NumgridBuilder from './NumgridBuilder';
import OrderBuilder from './OrderBuilder';
import ScrabbleBuilder from './ScrabbleBuilder';
import WordsearchBuilder from './WordsearchBuilder';
import WordLadderBuilder from './WordLadderBuilder';
import WordLadderV2Builder from './WordLadderV2Builder';
import WordWheelBuilder from './WordWheelBuilder';
import ChessBuilder from './ChessBuilder';
import CrosswordBuilder from './CrosswordBuilder';
import SudokuBuilder from './SudokuBuilder';
import CodewordBuilder from './CodewordBuilder';
import WordSquareBuilder from './WordSquareBuilder';
import NumberSquareBuilder from './NumberSquareBuilder';
import CanvasBuilder from './CanvasBuilder';

const PUZZLE_TYPES = [
    'word',
    'math',
    'ladder',
    'choice',
    'wordsearch',
    'order',
    'match',
    'connections',
    'image-tap',
    'image-order',
    'image-word',
    'numgrid',
    'scrabble',
    'word-wheel',
    'countdown',
    'clue-reveal',
    'chess',
    'word-ladder-v2',
    'crossword',
    'sudoku',
    'codeword',
    'word-square',
    'number-square',
    'canvas',
];

const QUESTION_HINTS: Record<string, string> = {
    word: 'Plain text or HTML. e.g. What word means...?',
    math: 'Plain text or HTML. e.g. If 2+2=5, what is 3+3?',
    ladder: 'word1, ____, word3, ____, word5',
    choice: 'prompt|option1|option2|option3|option4',
    order: '{"prompt":"Put these in order:","items":["Item A","Item B","Item C"]}',
    match: '{"prompt":"Match these:","left":["A","B"],"right":["1","2"]}',
    connections: '{"prompt":"Find the groups:","items":["a","b","c","d"],"groups":[...]}',
    'image-tap':
        '{"prompt":"Tap the target","image_url":"https://...","target":{"x":0.5,"y":0.5,"radius":0.1}}',
    'image-order': '{"prompt":"Order these images:","images":["url1","url2"]}',
    'image-word': '{"prompt":"What is shown in this image?","image_url":"https://..."}',
    numgrid:
        '{"prompt":"What number is missing?","grid":[1,2,null,4,5,6,7,8,9,10,11,12,13,14,15,16]}',
    scrabble:
        '{"prompt":"What is the highest score possible? e.g. mask 10","board":[null,null,null,"M",null,null,null,null],"modifiers":[null,null,null,"dw",null,null,null,null],"rack":["C","O","R","H","A","S","K"]}',
    'word-wheel':
        '{"prompt":"Find the 8-letter word in each wheel","wheels":[{"letters":["S","T",null,"R","L","I",null,"G"]},{"letters":[null,"L","I","M",null,"I","N","G"]}]}',
    countdown:
        '{"prompt":"Reach the target using the numbers and operators below:","target":473,"numbers":[75,50,8,3,6,2],"operators":["+","-","×","÷"]}',
    'clue-reveal':
        '{"prompt":"Who am I?","clues":["First clue (always visible)","Second clue (-10 pts to reveal)","Third clue (-10 pts to reveal)"]}',
    chess: '{"fen":"r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"}',
    'word-ladder-v2': 'start, end',
    canvas: '{"prompt":"What is this?","shapes":[{"type":"rect","x":100,"y":100,"w":200,"h":120,"fill":"#ff9f43","stroke":"#4ecca3","strokeWidth":3}]}',
    'number-square':
        '{"prompt":"Fill in the blanks.","cells":[1,null,1,null,1,null,1,null,1],"row_ops":[["+","+"],["+","+"],["+","+"]],"col_ops":[["+","+"],["+","+"],["+","+"]],"row_results":[3,3,3],"col_results":[3,3,3]}',
    'word-square': '{"prompt":"Fill the square.","size":3,"clues":["Clue 1","Clue 2","Clue 3"]}',
    codeword:
        '{"prompt":"Each number is a letter.","cells":[[1,2,3],[2,0,4],[5,4,6]],"givens":{"2":"A"}}',
    sudoku: '{"prompt":"Fill every row, column and 3x3 box with 1-9.","grid":"<81 digits, 0 for blanks>"}',
    crossword:
        '{"prompt":"Mini crossword","layout":["...",".#.","..."],"clues":{"across":{"1":"...","3":"..."},"down":{"1":"...","2":"..."}}}',
};

interface Props {
    puzzle?: AdminPuzzle;
}

export default function PuzzleForm({ puzzle }: Props) {
    const router = useRouter();
    const isNew = !puzzle;

    const [form, setForm] = useState({
        puzzle_date: puzzle?.puzzle_date ?? '',
        puzzle_type: puzzle?.puzzle_type ?? 'word',
        puzzle_name: puzzle?.puzzle_name ?? '',
        question: puzzle?.question ?? '',
        answer: puzzle?.answer ?? '',
        hint: puzzle?.hint ?? '',
        explanation: puzzle?.explanation ?? '',
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    // Every builder reports its generated question and answer the same way.
    const handleBuilderChange = useCallback((question: string, answer: string) => {
        setForm((prev) => ({ ...prev, question, answer }));
    }, []);

    function set(field: string, value: string) {
        setForm((prev) => ({ ...prev, [field]: value }));
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (form.puzzle_type === 'wordsearch') {
            const lines = form.question
                .split('\n')
                .filter((l) => !l.startsWith('Find:') && !l.startsWith('find:') && l.trim());
            const grid = lines.map((l) => l.trim().split(/\s+/));
            const directions = [
                [0, 1],
                [0, -1],
                [1, 0],
                [-1, 0],
                [1, 1],
                [1, -1],
                [-1, 1],
                [-1, -1],
            ];
            const wordList = form.answer.startsWith('~')
                ? form.answer.slice(1).split(' ').filter(Boolean)
                : [form.answer.toUpperCase()];
            for (const word of wordList) {
                const found = grid.some((_, r) =>
                    grid[r].some((__, c) =>
                        directions.some(([dr, dc]) =>
                            Array.from({ length: word.length }).every(
                                (_, i) => (grid[r + dr * i]?.[c + dc * i] ?? '') === word[i]
                            )
                        )
                    )
                );
                if (!found) {
                    setError(`Word "${word}" not found in grid — add it before saving`);
                    return;
                }
            }
        }
        if (form.puzzle_type === 'choice' && !form.answer.trim()) {
            setError('Correct option is required');
            return;
        }
        if (form.puzzle_type === 'order' && !form.answer.trim()) {
            setError('Correct order is required');
            return;
        }
        if (form.puzzle_type === 'match' && !form.answer.trim()) {
            setError('Match answer mapping is required');
            return;
        }
        if (form.puzzle_type === 'connections' && !form.answer.trim()) {
            setError('Connection groups are required');
            return;
        }
        if (form.puzzle_type === 'countdown' && !form.answer.trim()) {
            setError('Countdown answer is required');
            return;
        }
        if (form.puzzle_type === 'scrabble' && !form.answer.trim()) {
            setError('Scrabble answer is required');
            return;
        }
        if (form.puzzle_type === 'clue-reveal' && !form.answer.trim()) {
            setError('Clue reveal answer is required');
            return;
        }
        if (form.puzzle_type === 'numgrid' && !form.answer.trim()) {
            setError('Missing number is required');
            return;
        }
        if (form.puzzle_type === 'ladder' && !form.question.includes('____')) {
            setError('At least one blank step is required');
            return;
        }
        if (form.puzzle_type === 'ladder' && !form.answer.trim()) {
            setError('At least one blank answer is required');
            return;
        }
        if (
            form.puzzle_type === 'word-ladder-v2' &&
            form.question.split(',').filter((word) => word.trim()).length !== 2
        ) {
            setError('A start and end word are required');
            return;
        }
        if (form.puzzle_type === 'word-wheel' && !form.answer.trim()) {
            setError('At least one answer word is required');
            return;
        }
        if (form.puzzle_type === 'crossword' && !form.answer.trim()) {
            setError('Crossword grid is required');
            return;
        }
        if (form.puzzle_type === 'chess' && !form.answer.trim()) {
            setError('Chess mating move is required');
            return;
        }
        setLoading(true);
        setError('');
        try {
            const data = {
                ...form,
                hint: form.hint,
                explanation: form.explanation || null,
            };
            if (isNew) {
                await api.admin.createPuzzle(data);
            } else {
                await api.admin.updatePuzzle(puzzle.id, data);
            }
            router.push('/admin/puzzles');
            router.refresh();
        } catch (err: any) {
            setError(err.message ?? 'Failed to save');
        } finally {
            setLoading(false);
        }
    }

    return (
        <form className="sage-panel sage-admin-editor" onSubmit={handleSubmit}>
            <div className="sage-admin-field">
                <label htmlFor="puzzle-date">Date (YYYY-MM-DD)</label>
                <input
                    id="puzzle-date"
                    type="date"
                    value={form.puzzle_date}
                    onChange={(e) => set('puzzle_date', e.target.value)}
                    required
                    style={{ width: '100%' }}
                />
            </div>

            <div className="sage-admin-field">
                <label htmlFor="puzzle-type">Type</label>
                <select
                    id="puzzle-type"
                    value={form.puzzle_type}
                    onChange={(e) => set('puzzle_type', e.target.value)}
                    style={{ width: '100%' }}
                >
                    {PUZZLE_TYPES.map((t) => (
                        <option key={t} value={t}>
                            {t}
                        </option>
                    ))}
                </select>
            </div>

            <div className="sage-admin-field">
                <label htmlFor="puzzle-name">Name</label>
                <input
                    id="puzzle-name"
                    type="text"
                    value={form.puzzle_name}
                    onChange={(e) => set('puzzle_name', e.target.value)}
                    placeholder="Puzzle display name"
                    style={{ width: '100%' }}
                />
            </div>

            {form.puzzle_type === 'wordsearch' ? (
                <section className="sage-admin-builder">
                    <h2>Grid Builder</h2>
                    <WordsearchBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'choice' ? (
                <section className="sage-admin-builder">
                    <h2>Choice Builder</h2>
                    <ChoiceBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'connections' ? (
                <section className="sage-admin-builder">
                    <h2>Connections Builder</h2>
                    <ConnectionsBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'countdown' ? (
                <section className="sage-admin-builder">
                    <h2>Countdown Builder</h2>
                    <CountdownBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'clue-reveal' ? (
                <section className="sage-admin-builder">
                    <h2>Clue Reveal Builder</h2>
                    <ClueRevealBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'order' ? (
                <section className="sage-admin-builder">
                    <h2>Order Builder</h2>
                    <OrderBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'match' ? (
                <section className="sage-admin-builder">
                    <h2>Match Builder</h2>
                    <MatchBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'ladder' ? (
                <section className="sage-admin-builder">
                    <h2>Word Ladder Builder</h2>
                    <WordLadderBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'word-ladder-v2' ? (
                <section className="sage-admin-builder">
                    <h2>Word Ladder V2 Builder</h2>
                    <WordLadderV2Builder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'crossword' ? (
                <section className="sage-admin-builder">
                    <h2>Crossword Builder</h2>
                    <CrosswordBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'canvas' ? (
                <section className="sage-admin-builder">
                    <h2>Canvas Builder</h2>
                    <CanvasBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'number-square' ? (
                <section className="sage-admin-builder">
                    <h2>Number Square Builder</h2>
                    <NumberSquareBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'word-square' ? (
                <section className="sage-admin-builder">
                    <h2>Word Square Builder</h2>
                    <WordSquareBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'codeword' ? (
                <section className="sage-admin-builder">
                    <h2>Codeword Builder</h2>
                    <CodewordBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'sudoku' ? (
                <section className="sage-admin-builder">
                    <h2>Sudoku Builder</h2>
                    <SudokuBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'numgrid' ? (
                <section className="sage-admin-builder">
                    <h2>Number Grid Builder</h2>
                    <NumgridBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'scrabble' ? (
                <section className="sage-admin-builder">
                    <h2>Scrabble Builder</h2>
                    <ScrabbleBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'word-wheel' ? (
                <section className="sage-admin-builder">
                    <h2>Word Wheel Builder</h2>
                    <WordWheelBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : form.puzzle_type === 'chess' ? (
                <section className="sage-admin-builder">
                    <h2>Chess Builder</h2>
                    <ChessBuilder
                        question={form.question}
                        answer={form.answer}
                        onChange={handleBuilderChange}
                    />
                </section>
            ) : (
                <>
                    <div className="sage-admin-field">
                        <label htmlFor="puzzle-question">Question</label>
                        <textarea
                            id="puzzle-question"
                            value={form.question}
                            onChange={(e) => set('question', e.target.value)}
                            required
                            rows={4}
                            style={{ width: '100%', resize: 'vertical' }}
                            placeholder={QUESTION_HINTS[form.puzzle_type] ?? ''}
                        />
                    </div>
                    <div className="sage-admin-field">
                        <label htmlFor="puzzle-answer">
                            Answer{' '}
                            <span className="muted">
                                (| for alternatives, ~ prefix for unordered)
                            </span>
                        </label>
                        <input
                            id="puzzle-answer"
                            type="text"
                            value={form.answer}
                            onChange={(e) => set('answer', e.target.value)}
                            required
                            style={{ width: '100%' }}
                        />
                    </div>
                </>
            )}

            <div className="sage-admin-field">
                <label htmlFor="puzzle-hint">
                    Hint <span className="muted">(optional)</span>
                </label>
                <input
                    id="puzzle-hint"
                    type="text"
                    value={form.hint}
                    onChange={(e) => set('hint', e.target.value)}
                    style={{ width: '100%' }}
                />
            </div>

            <div className="sage-admin-field">
                <label htmlFor="puzzle-explanation">
                    Explanation <span className="muted">(optional, shown after solving)</span>
                </label>
                <textarea
                    id="puzzle-explanation"
                    value={form.explanation}
                    onChange={(e) => set('explanation', e.target.value)}
                    rows={3}
                    style={{ width: '100%', resize: 'vertical' }}
                    placeholder="Explain the logic behind the answer"
                />
            </div>

            {error && (
                <p className="error sage-editor-feedback" role="alert">
                    {error}
                </p>
            )}

            <button type="submit" className="sage-primary sage-editor-submit" disabled={loading}>
                {loading ? 'Saving...' : isNew ? 'Create Puzzle' : 'Save Changes'}
            </button>
        </form>
    );
}
