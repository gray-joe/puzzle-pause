'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, Puzzle, AttemptDetail } from '@/lib/api';
import { CrosswordSolution } from './CrosswordPuzzle';
import { SudokuSolution } from './SudokuPuzzle';
import { CodewordSolution } from './CodewordPuzzle';
import { WordSquareSolution } from './WordSquarePuzzle';
import { NumberSquareSolution } from './NumberSquarePuzzle';

interface Props {
    puzzle: Puzzle;
    attempt: AttemptDetail;
    answer: string | null;
    submittedAnswer?: string | null;
    streak?: number | null;
    isArchive?: boolean;
    isLoggedIn?: boolean;
}

// SQLite-backed API timestamps can omit the offset; the backend treats them as UTC.
function parseTimestamp(value: string | null | undefined): Date | null {
    if (!value) return null;
    const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`;
    const date = new Date(normalized);
    return Number.isFinite(date.getTime()) ? date : null;
}

function elapsedSeconds(
    openedAt: string | null | undefined,
    completedAt: string | null
): number | null {
    const start = parseTimestamp(openedAt);
    const end = parseTimestamp(completedAt);
    return start && end ? Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000)) : null;
}

function getTimeBracket(
    openedAt: string | null,
    completedAt: string | null
): { base: number; label: string } | null {
    const seconds = elapsedSeconds(openedAt, completedAt);
    if (seconds === null) return null;
    const minutes = Math.floor(seconds / 60);

    if (minutes <= 10) return { base: 100, label: 'under 10 mins' };
    if (minutes <= 15) return { base: 90, label: '10-15 mins' };
    if (minutes <= 30) return { base: 75, label: '15-30 mins' };
    if (minutes <= 60) return { base: 50, label: '30-60 mins' };
    return { base: 30, label: 'over 60 mins' };
}

function formatDuration(
    openedAt: string | null | undefined,
    completedAt: string | null
): string | null {
    const seconds = elapsedSeconds(openedAt, completedAt);
    if (seconds === null) return null;
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

function formatAnswers(answer: string): string[] {
    return answer
        .split('|')
        .map((a) => (a.startsWith('~') ? a.slice(1).trim() : a.trim()))
        .filter(Boolean);
}

function formatOrderAnswer(answer: string, question: string): string[] | null {
    try {
        const { items } = JSON.parse(question) as { items: string[] };
        return answer
            .split(',')
            .map((idx) => items[Number(idx)])
            .filter(Boolean);
    } catch {
        return null;
    }
}

function formatMatchAnswer(
    answer: string,
    question: string
): { left: string; right: string }[] | null {
    try {
        const { left, right } = JSON.parse(question) as { left: string[]; right: string[] };
        return answer
            .split(',')
            .map((idx, i) => ({ left: left[i], right: right[Number(idx)] }))
            .filter((p) => p.left && p.right);
    } catch {
        return null;
    }
}

function formatConnectionsAnswer(
    answer: string,
    question: string
): { category: string; items: string[] }[] | null {
    try {
        const { items, categories } = JSON.parse(question) as {
            items: string[];
            categories?: string[];
        };
        return answer.split('|').map((group, i) => ({
            category: categories?.[i] ?? `Group ${i + 1}`,
            items: group
                .split(',')
                .map((idx) => items[Number(idx)])
                .filter(Boolean),
        }));
    } catch {
        return null;
    }
}

// Grid-style puzzles show their answer as a filled grid rather than text.
const SOLUTION_VIEWS: Record<string, React.ComponentType<{ question: string; answer: string }>> = {
    'number-square': NumberSquareSolution,
    'word-square': WordSquareSolution,
    codeword: CodewordSolution,
    sudoku: SudokuSolution,
    crossword: CrosswordSolution,
};

export default function ResultPanel({
    puzzle,
    attempt,
    answer,
    submittedAnswer,
    streak,
    isArchive,
    isLoggedIn,
}: Props) {
    const router = useRouter();
    const [anotherLoading, setAnotherLoading] = useState(false);
    const [anotherError, setAnotherError] = useState('');
    const solvedAt = parseTimestamp(attempt.completed_at);
    const completedStr = solvedAt
        ? `${solvedAt.getUTCFullYear()}-${String(solvedAt.getUTCMonth() + 1).padStart(2, '0')}-${String(solvedAt.getUTCDate()).padStart(2, '0')} ${String(solvedAt.getUTCHours()).padStart(2, '0')}:${String(solvedAt.getUTCMinutes()).padStart(2, '0')}:${String(solvedAt.getUTCSeconds()).padStart(2, '0')}`
        : null;

    const rawTimeBracket = getTimeBracket(attempt.opened_at ?? null, attempt.completed_at);
    const timeBracket = rawTimeBracket
        ? {
              base: Math.max(0, rawTimeBracket.base),
              label: rawTimeBracket.base <= 0 ? 'solved after 24h+' : rawTimeBracket.label,
          }
        : null;
    const wrongPenalty = attempt.incorrect_guesses * 5;
    const hintPenalty = attempt.hint_used * 10;
    const archivePenalty = isArchive ? 10 : 0;

    const puzzleName = puzzle.puzzle_name || puzzle.puzzle_type;
    const gaveUp = attempt.gave_up ?? false;
    const duration = formatDuration(attempt.opened_at, attempt.completed_at);
    const timeStr = duration ? ` in ${duration}` : '';
    const shareText = gaveUp
        ? isArchive
            ? `I tried ${puzzleName} on Puzzle Pause! https://puzzlepause.app/archive/${puzzle.id}`
            : `I tried today's Puzzle Pause! https://puzzlepause.app`
        : isLoggedIn
          ? isArchive
              ? `I scored ${attempt.score} on Puzzle Pause #${puzzle.puzzle_number ?? puzzle.id}${timeStr}! https://puzzlepause.app/archive/${puzzle.id}`
              : `I scored ${attempt.score} on today's Puzzle Pause${timeStr}! https://puzzlepause.app`
          : isArchive
            ? `I solved ${puzzleName} on Puzzle Pause! https://puzzlepause.app/archive/${puzzle.id}`
            : `I solved ${puzzleName} on Puzzle Pause${timeStr}! https://puzzlepause.app`;

    function share() {
        navigator.clipboard.writeText(shareText).catch(() => {});
    }

    async function openAnotherPuzzle() {
        if (anotherLoading) return;
        setAnotherLoading(true);
        setAnotherError('');
        try {
            const { puzzle_id } = await api.archive.randomUncompleted();
            if (puzzle_id == null) {
                setAnotherError('You have completed every available puzzle.');
                return;
            }
            router.push(`/archive/${puzzle_id}`);
        } catch {
            setAnotherError('Could not find another puzzle. Please try again.');
        } finally {
            setAnotherLoading(false);
        }
    }

    const isOrderPuzzle = puzzle.puzzle_type === 'order';
    const isConnectionsPuzzle = puzzle.puzzle_type === 'connections';
    const isMatchPuzzle = puzzle.puzzle_type === 'match';
    const isWordLadderV2Puzzle = puzzle.puzzle_type === 'word-ladder-v2';
    const connectionsGroups =
        isConnectionsPuzzle && answer ? formatConnectionsAnswer(answer, puzzle.question) : null;
    const matchPairs = isMatchPuzzle && answer ? formatMatchAnswer(answer, puzzle.question) : null;
    const displayAnswers = answer
        ? isOrderPuzzle
            ? (formatOrderAnswer(answer, puzzle.question) ?? formatAnswers(answer))
            : formatAnswers(answer)
        : [];

    const SolutionView = SOLUTION_VIEWS[puzzle.puzzle_type];

    return (
        <div style={{ marginTop: 24 }} data-testid="result-panel">
            {SolutionView && answer ? (
                <div style={{ marginBottom: 16 }} data-testid="result-answer">
                    {gaveUp ? 'The solution was:' : 'Congratulations! The solution was:'}
                    <SolutionView question={puzzle.question} answer={answer} />
                </div>
            ) : matchPairs ? (
                <div style={{ marginBottom: 16 }} data-testid="result-answer">
                    <div style={{ marginBottom: 8 }}>
                        {gaveUp
                            ? 'The correct matches were:'
                            : 'Congratulations! The correct matches were:'}
                    </div>
                    {matchPairs.map((pair, i) => (
                        <div key={i} style={{ marginBottom: 4 }}>
                            <span style={{ color: 'var(--teal)' }}>{pair.left}</span>
                            {' → '}
                            {pair.right}
                        </div>
                    ))}
                </div>
            ) : connectionsGroups ? (
                <div style={{ marginBottom: 16 }} data-testid="result-answer">
                    <div style={{ marginBottom: 8 }}>
                        {gaveUp ? 'The groups were:' : 'Congratulations! The groups were:'}
                    </div>
                    {connectionsGroups.map((group, i) => (
                        <div key={i} style={{ marginBottom: 4 }}>
                            <span style={{ color: 'var(--teal)' }}>{group.category}:</span>{' '}
                            {group.items.join(', ')}
                        </div>
                    ))}
                </div>
            ) : isWordLadderV2Puzzle ? (
                <div style={{ marginBottom: 16 }} data-testid="result-answer">
                    {!gaveUp && <div style={{ marginBottom: 8 }}>Congratulations!</div>}
                    {answer && (
                        <div style={{ marginBottom: 8 }}>
                            Example shortest route:{' '}
                            <span style={{ color: 'var(--teal)' }}>{answer}</span>
                        </div>
                    )}
                    {submittedAnswer && !gaveUp && (
                        <div data-testid="result-your-answer">
                            Your answer:{' '}
                            <span style={{ color: 'var(--teal)' }}>{submittedAnswer}</span>
                        </div>
                    )}
                </div>
            ) : (
                displayAnswers.length > 0 && (
                    <div style={{ marginBottom: 16 }} data-testid="result-answer">
                        {gaveUp ? '' : 'Congratulations! '}
                        {`The correct ${isOrderPuzzle ? 'order' : 'answer'} was`}{' '}
                        <span style={{ color: 'var(--teal)' }}>
                            {isOrderPuzzle
                                ? displayAnswers.map((item, i) => (
                                      <span key={i}>
                                          {i + 1}. {item}
                                          {i < displayAnswers.length - 1 ? ', ' : ''}
                                      </span>
                                  ))
                                : displayAnswers.join(', ')}
                        </span>
                    </div>
                )
            )}

            {/* Score box */}
            <div className="puzzle-box" style={{ flexDirection: 'column' }}>
                <div
                    style={{
                        fontSize: gaveUp ? '2em' : '3em',
                        color: 'var(--teal)',
                        fontWeight: 'bold',
                    }}
                    data-testid="result-score"
                >
                    {gaveUp ? 'Gave up' : attempt.score}
                </div>
                {!gaveUp && <div className="muted">points</div>}
            </div>

            {isLoggedIn && !gaveUp && (
                <div style={{ marginTop: 16 }}>
                    {completedStr && (
                        <div className="muted" style={{ marginBottom: 8 }}>
                            Completed: {completedStr}
                        </div>
                    )}
                    {timeBracket && (
                        <div className="muted" style={{ marginBottom: 8 }}>
                            Time bonus: {timeBracket.base} pts ({timeBracket.label})
                        </div>
                    )}
                    <div className="muted" style={{ marginBottom: 8 }}>
                        Wrong guesses: {wrongPenalty > 0 ? `-${wrongPenalty}` : '0'} pts
                    </div>
                    <div className="muted" style={{ marginBottom: 8 }}>
                        Hints: {hintPenalty > 0 ? `-${hintPenalty}` : '0'} pts
                    </div>
                    {archivePenalty > 0 && (
                        <div className="muted" style={{ marginBottom: 8 }}>
                            Archive puzzle: -{archivePenalty} pts
                        </div>
                    )}

                    <hr className="nav-line" />

                    <div style={{ color: 'var(--teal)', marginBottom: 8 }}>
                        Final score: {attempt.score} pts
                    </div>
                </div>
            )}

            {puzzle.explanation && (
                <div className="puzzle-box" style={{ flexDirection: 'column', marginBottom: 16 }}>
                    <div style={{ color: 'var(--teal)', marginBottom: 8 }}>How it works</div>
                    <div data-testid="result-explanation">{puzzle.explanation}</div>
                </div>
            )}

            {!gaveUp && !isArchive && streak != null && streak > 0 && (
                <div style={{ color: 'var(--teal)', marginBottom: 16 }} data-testid="result-streak">
                    Streak: {streak} day{streak !== 1 ? 's' : ''}
                </div>
            )}

            {!isLoggedIn && (
                <div className="muted" style={{ marginBottom: 16 }}>
                    <Link href="/login">Log in</Link> to save your scores and compete in leagues.
                </div>
            )}

            <button className="action-btn" onClick={share} data-testid="share-btn">
                <span className="gt">&gt;</span>Share result
            </button>

            <button
                className="action-btn"
                onClick={openAnotherPuzzle}
                disabled={anotherLoading}
                data-testid="another-puzzle-btn"
                style={{ display: 'flex', alignItems: 'center' }}
            >
                <span className="gt">&gt;</span>
                <span>
                    <span style={{ display: 'block', fontSize: '1.5em', fontWeight: 700 }}>
                        {anotherLoading ? 'Finding one...' : 'Another?'}
                    </span>
                    <span className="muted" style={{ display: 'block', fontSize: '0.8em' }}>
                        Jump to a random, uncompleted puzzle
                    </span>
                </span>
            </button>
            {anotherError && (
                <div className="muted" role="status" data-testid="another-puzzle-error">
                    {anotherError}
                </div>
            )}

            {isLoggedIn && !isArchive && (
                <Link
                    href="/leagues"
                    className="action-btn"
                    style={{ display: 'block', marginTop: 0 }}
                >
                    <span className="gt">&gt;</span>View Leagues
                </Link>
            )}

            {!isLoggedIn && (
                <Link
                    href="/login"
                    className="action-btn"
                    style={{ display: 'block', marginTop: 0 }}
                >
                    <span className="gt">&gt;</span>Login
                </Link>
            )}
        </div>
    );
}
