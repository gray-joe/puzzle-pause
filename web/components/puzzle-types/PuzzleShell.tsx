'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Puzzle, AttemptDetail, AttemptResult, ProgressEntries } from '@/lib/api';
import { usePuzzleProgress } from '@/lib/usePuzzleProgress';
import { formatPuzzleDate, puzzleTypeLabel } from '@/lib/puzzlePresentation';
import SageHero from '@/components/ui/SageHero';
import WordPuzzle from './WordPuzzle';
import MathPuzzle from './MathPuzzle';
import LadderPuzzle from './LadderPuzzle';
import ChoicePuzzle from './ChoicePuzzle';
import WordsearchPuzzle from './WordsearchPuzzle';
import OrderPuzzle from './OrderPuzzle';
import MatchPuzzle from './MatchPuzzle';
import ConnectionsPuzzle from './ConnectionsPuzzle';
import ImageTapPuzzle from './ImageTapPuzzle';
import ImageOrderPuzzle from './ImageOrderPuzzle';
import ImageWordPuzzle from './ImageWordPuzzle';
import NumGridPuzzle from './NumGridPuzzle';
import ScrabblePuzzle from './ScrabblePuzzle';
import WordWheelPuzzle from './WordWheelPuzzle';
import CountdownPuzzle from './CountdownPuzzle';
import ClueRevealPuzzle from './ClueRevealPuzzle';
import ChessPuzzle from './ChessPuzzle';
import WordLadderV2Puzzle from './WordLadderV2Puzzle';
import CrosswordPuzzle from './CrosswordPuzzle';
import SudokuPuzzle from './SudokuPuzzle';
import CodewordPuzzle from './CodewordPuzzle';
import WordSquarePuzzle from './WordSquarePuzzle';
import NumberSquarePuzzle from './NumberSquarePuzzle';
import CanvasPuzzle from './CanvasPuzzle';
import ResultPanel from './ResultPanel';

const playHelp: Record<string, string> = {
    'word-ladder-v2':
        'Change one letter per step. Each row must be an English word, and the final step must reach the goal.',
    connections: 'Select related phrases, then group them. You can edit any group before checking.',
    sudoku: 'Use 1–9 once in each row, column, and box. Tap a square and use the number pad. Use Notes for candidates.',
    wordsearch:
        'Tap the first and last letters in spelling order, or type the word. Words can run across, down, or diagonally.',
};

interface Props {
    puzzle: Puzzle;
    initialAttempt?: AttemptDetail;
    isArchive?: boolean;
    isPreview?: boolean;
    isLoggedIn?: boolean;
    progressUserId?: number | null;
    onAttempt: (
        guess: string,
        openedAt: string,
        penalties: { incorrect_guesses: number; hints_used: number }
    ) => Promise<AttemptResult>;
    onHint: (hintsRevealed: number) => Promise<{ hint: string; total_hints: number }>;
    onGiveUp: () => Promise<AttemptResult>;
}

function completionStatsLines(puzzle: Puzzle): string[] | null {
    const stats = puzzle.completion_stats;
    if (!stats) return null;

    const averageScore = stats.average_score == null ? 'N/A' : stats.average_score;
    let timeTaken = 'N/A';
    if (stats.average_seconds != null) {
        const minutes = Math.floor(stats.average_seconds / 60);
        const seconds = stats.average_seconds % 60;
        timeTaken = `${minutes} minute${minutes === 1 ? '' : 's'} ${seconds} second${seconds === 1 ? '' : 's'}`;
    }

    return [
        `Solved by: ${stats.completion_percentage}%`,
        `Average score: ${averageScore}`,
        `Average time taken: ${timeTaken}`,
    ];
}

export default function PuzzleShell({
    puzzle,
    initialAttempt,
    isArchive,
    isPreview,
    isLoggedIn,
    progressUserId,
    onAttempt,
    onHint,
    onGiveUp,
}: Props) {
    const router = useRouter();
    const [attempt, setAttempt] = useState<AttemptDetail | undefined>(initialAttempt);
    const [feedback, setFeedback] = useState<string>('');
    const [hint, setHint] = useState<string | null>(puzzle.revealed_hint ?? null);
    const [hintUsed, setHintUsed] = useState(!!initialAttempt?.hint_used);
    const [hintsRevealed, setHintsRevealed] = useState(() =>
        ['connections', 'clue-reveal'].includes(puzzle.puzzle_type)
            ? (initialAttempt?.hint_used ?? 0)
            : 0
    );
    const [totalHints, setTotalHints] = useState<number>(puzzle.total_hints ?? 0);
    const [loading, setLoading] = useState(false);
    const [confirmGiveUp, setConfirmGiveUp] = useState(false);
    const [answer, setAnswer] = useState<string | null>((puzzle as any).answer ?? null);
    const [submittedAnswer, setSubmittedAnswer] = useState<string | null>(null);
    const [puzzleQuestion, setPuzzleQuestion] = useState(puzzle.question);
    const [explanation, setExplanation] = useState<string | null>(puzzle.explanation ?? null);
    const [streak, setStreak] = useState<number | null>(null);
    const [lengthPenaltyApplied, setLengthPenaltyApplied] = useState(false);
    const [incorrectGuesses, setIncorrectGuesses] = useState(
        initialAttempt?.incorrect_guesses ?? 0
    );
    const [openedAt, setOpenedAt] = useState(
        () => initialAttempt?.opened_at ?? new Date().toISOString()
    );

    const solved = attempt?.solved ?? false;
    const gaveUp = attempt?.gave_up ?? false;
    const completed = solved || gaveUp;
    const puzzleType = puzzleTypeLabel(puzzle.puzzle_type);
    const hero = (
        <SageHero
            title={puzzle.puzzle_name || puzzleType}
            testId={isPreview ? 'preview-puzzle-title' : 'title'}
            heading={isPreview ? 'h2' : 'h1'}
            eyebrow={
                <>
                    {completed
                        ? gaveUp
                            ? 'Solution revealed'
                            : 'Puzzle solved'
                        : isPreview
                          ? 'Preview'
                          : isArchive
                            ? puzzleType
                            : 'Today'}
                    <span aria-hidden="true">·</span>
                    <time dateTime={puzzle.puzzle_date} data-testid="puzzle-date">
                        {formatPuzzleDate(puzzle.puzzle_date, {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                        })}
                    </time>
                </>
            }
        >
            {!completed && puzzle.puzzle_type === 'word-ladder-v2' && (
                <p>Change one letter on every step.</p>
            )}
        </SageHero>
    );
    const statsLines = completionStatsLines(puzzle);
    const completionStats = statsLines && (
        <div className="content-meta muted">
            <div data-testid="completion-stats">
                {statsLines.map((line, index) => (
                    <span key={index}>
                        {line}
                        {index < statsLines.length - 1 && <br />}
                    </span>
                ))}
            </div>
            <details style={{ marginTop: 4 }}>
                <summary style={{ cursor: 'pointer', fontSize: '0.85em' }}>
                    About these stats
                </summary>
                <p>Community snapshot at load (may not include your latest solve).</p>
                <p>Solve rate uses recorded participants; average score uses signed-in solves.</p>
            </details>
        </div>
    );
    const progress = usePuzzleProgress({
        puzzle,
        userId: progressUserId,
        completed,
        metadata: {
            opened_at: openedAt,
            incorrect_guesses: incorrectGuesses,
            hint,
            hint_used: hintUsed ? 1 : 0,
        },
        onRestore: (saved) => {
            setOpenedAt(saved.opened_at);
            setIncorrectGuesses(saved.incorrect_guesses);
            setHint(saved.hint);
            setHintUsed(saved.hint_used > 0);
        },
    });

    async function submitGuess(guess: string) {
        if (completed || loading) return;
        setLoading(true);
        setFeedback('');
        try {
            const result = await onAttempt(guess, openedAt, {
                incorrect_guesses: incorrectGuesses,
                hints_used: isMultiHint ? hintsRevealed : hintUsed ? 1 : 0,
            });
            if (result.gave_up) {
                setAttempt({
                    solved: false,
                    gave_up: true,
                    score: 0,
                    incorrect_guesses: incorrectGuesses,
                    hint_used: isMultiHint ? hintsRevealed : hintUsed ? 1 : 0,
                    completed_at: new Date().toISOString(),
                    opened_at: openedAt,
                });
                setAnswer(result.answer ?? null);
                if (result.question) setPuzzleQuestion(result.question);
                setExplanation(result.explanation ?? null);
                setStreak(null);
            } else if (result.correct) {
                setSubmittedAnswer(guess);
                setAttempt({
                    solved: true,
                    gave_up: false,
                    score: result.score,
                    incorrect_guesses: incorrectGuesses,
                    hint_used: isMultiHint ? hintsRevealed : hintUsed ? 1 : 0,
                    completed_at: new Date().toISOString(),
                    opened_at: openedAt,
                });
                setAnswer(result.answer ?? null);
                if (result.question) setPuzzleQuestion(result.question);
                setExplanation(result.explanation ?? null);
                setStreak(result.streak ?? null);
                setLengthPenaltyApplied(!!result.length_penalty_applied);
                setFeedback('');
            } else {
                const newCount = incorrectGuesses + 1;
                setIncorrectGuesses(newCount);
                setFeedback(`Wrong. ${newCount} incorrect guess${newCount !== 1 ? 'es' : ''}.`);
            }
            if (!isLoggedIn && !isPreview && (result.correct || result.gave_up)) router.refresh();
            return result;
        } catch (err: any) {
            setFeedback(err.message ?? 'Error submitting guess');
        } finally {
            setLoading(false);
        }
    }

    async function revealHint(): Promise<boolean> {
        if (loading) return false;
        const isConnections = puzzle.puzzle_type === 'connections';
        const isClueReveal = puzzle.puzzle_type === 'clue-reveal';
        const isMultiHint = isConnections || isClueReveal;
        if (!isMultiHint && hintUsed) return true;
        setLoading(true);
        try {
            const { hint: h, total_hints } = await onHint(hintsRevealed);
            setHint((prev) => (prev ? `${prev}|${h}` : h));
            setHintUsed(true);
            setTotalHints(total_hints);
            if (isMultiHint) {
                setHintsRevealed((n) => n + 1);
            }
            return true;
        } catch (err: any) {
            setFeedback(err.message ?? 'No hint available');
            return false;
        } finally {
            setLoading(false);
        }
    }

    async function giveUp() {
        if (completed || loading) return;
        setLoading(true);
        setFeedback('');
        try {
            const result = await onGiveUp();
            if (result.gave_up) {
                setAttempt({
                    solved: false,
                    gave_up: true,
                    score: result.score ?? 0,
                    incorrect_guesses: incorrectGuesses,
                    hint_used: isMultiHint ? hintsRevealed : hintUsed ? 1 : 0,
                    completed_at: new Date().toISOString(),
                    opened_at: openedAt,
                });
                setAnswer(result.answer ?? null);
                if (result.question) setPuzzleQuestion(result.question);
                setExplanation(result.explanation ?? null);
                setStreak(result.streak ?? null);
                if (!isLoggedIn && !isPreview) router.refresh();
            }
        } catch (err: any) {
            setFeedback(err.message ?? 'Error giving up');
        } finally {
            setLoading(false);
        }
    }

    const isConnections = puzzle.puzzle_type === 'connections';
    const isClueReveal = puzzle.puzzle_type === 'clue-reveal';
    const isMultiHint = isConnections || isClueReveal;
    const showHintBtn = isMultiHint
        ? !completed && hintsRevealed < totalHints
        : puzzle.has_hint && !hintUsed && !completed;

    const puzzleProps = {
        puzzle,
        solved: completed,
        onSubmit: submitGuess,
        onHint: revealHint,
        loading,
        hint,
        hintsRevealed,
        canRevealClue: isClueReveal && showHintBtn,
        initialEntries: progress.initialEntries,
        onProgress: progress.enabled ? progress.changeEntries : undefined,
        onResetBoard: () => setFeedback(''),
    };

    if (completed && attempt) {
        return (
            <div data-testid="puzzle-shell">
                {hero}
                {isArchive && (
                    <div className="content-meta muted-dark">
                        Archived puzzles score like the daily puzzle with a -10 archive deduction.
                    </div>
                )}
                {lengthPenaltyApplied && (
                    <div className="content-meta muted-dark" data-testid="length-penalty-note">
                        A shorter route existed for this ladder, so a 10 point penalty was applied.
                    </div>
                )}
                <ResultPanel
                    puzzle={{ ...puzzle, question: puzzleQuestion, explanation }}
                    attempt={attempt}
                    answer={answer}
                    submittedAnswer={submittedAnswer}
                    streak={streak}
                    isArchive={isArchive}
                    isLoggedIn={isLoggedIn}
                />
                {completionStats}
            </div>
        );
    }

    return (
        <div data-testid="puzzle-shell">
            {hero}
            {playHelp[puzzle.puzzle_type] && (
                <details className="sage-disclosure sage-game-help">
                    <summary data-testid="how-to-play-link">How to play</summary>
                    <p className="sage-panel sage-caption">{playHelp[puzzle.puzzle_type]}</p>
                </details>
            )}
            {progress.conflict && (
                <div className="content-meta" data-testid="progress-conflict">
                    {progress.conflict.completed ||
                    progress.conflict.question !== puzzle.question ? (
                        <button className="action-btn" onClick={() => window.location.reload()}>
                            Reload puzzle
                        </button>
                    ) : (
                        <>
                            <p>Choose which copy to keep. The other copy will be replaced.</p>
                            <button
                                className="action-btn"
                                onClick={() => progress.resolveConflict(true)}
                            >
                                Use account progress
                            </button>
                            <button
                                className="action-btn secondary"
                                onClick={() => progress.resolveConflict(false)}
                            >
                                Keep this device’s progress
                            </button>
                        </>
                    )}
                </div>
            )}
            {progress.ready && (
                <PuzzleTypeRenderer
                    key={progress.generation}
                    type={puzzle.puzzle_type}
                    {...puzzleProps}
                    loading={loading || !!progress.conflict}
                />
            )}

            {feedback && (
                <div
                    className="error"
                    style={{ marginTop: 12 }}
                    data-testid="puzzle-feedback"
                    role="status"
                >
                    {feedback}
                </div>
            )}

            <div className="sage-actions sage-game-actions">
                {showHintBtn && !isClueReveal && puzzle.puzzle_type !== 'countdown' && (
                    <button
                        className="sage-secondary"
                        onClick={revealHint}
                        disabled={loading || !progress.ready || !!progress.conflict}
                        data-testid="hint-btn"
                    >
                        Reveal hint
                        <span className="muted"> (-10 pts)</span>
                    </button>
                )}
                {hint && !isConnections && !isClueReveal && (
                    <div className="content-meta" style={{ marginTop: 8 }} data-testid="hint">
                        Hint: {hint}
                    </div>
                )}
                <button
                    className="sage-quiet"
                    onClick={() => setConfirmGiveUp(!confirmGiveUp)}
                    disabled={loading || !progress.ready || !!progress.conflict}
                    data-testid="give-up-btn"
                    aria-expanded={confirmGiveUp}
                >
                    Give up
                </button>
            </div>
            {confirmGiveUp && (
                <div className="sage-panel sage-caption">
                    <p>Giving up ends the puzzle for 0 points and reveals the solution.</p>
                    <div className="sage-actions">
                        <button
                            type="button"
                            className="sage-secondary"
                            onClick={() => setConfirmGiveUp(false)}
                        >
                            Keep playing
                        </button>
                        <button
                            type="button"
                            className="sage-quiet sage-danger"
                            disabled={loading}
                            onClick={giveUp}
                            data-testid="confirm-give-up-btn"
                        >
                            Reveal solution
                        </button>
                    </div>
                </div>
            )}

            {!isLoggedIn && !isArchive && (
                <div className="content-meta" style={{ marginTop: 16 }}>
                    <Link href="/login" data-testid="login-link">
                        Log in
                    </Link>{' '}
                    to save your score.
                </div>
            )}

            {progress.enabled && (
                <div className="sage-board-status" data-testid="progress-status" role="status">
                    {!progress.ready ? 'Loading saved progress…' : progress.status} The scoring
                    timer continues while you are away.
                    {progress.ready &&
                        !progress.conflict &&
                        progressUserId != null &&
                        ['sudoku', 'crossword', 'codeword'].includes(puzzle.puzzle_type) &&
                        /unavailable|Unable/.test(progress.status) && (
                            <button className="sage-secondary" onClick={progress.retry}>
                                Retry sync
                            </button>
                        )}
                </div>
            )}
            {completionStats}
            {!playHelp[puzzle.puzzle_type] && puzzle.puzzle_type !== 'match' && (
                <Link href="/how-to-play" className="sage-quiet" data-testid="how-to-play-link">
                    How to play
                </Link>
            )}

            <div
                className="content-meta muted-dark"
                style={{ marginTop: 12 }}
                data-testid="puzzle-instructions"
            >
                {isArchive
                    ? 'Archived puzzles score like the daily puzzle with a -10 archive deduction.'
                    : 'Solve within 10 mins for 100 pts, 15 mins for 90, 30 mins for 75, 60 mins for 50. -5 per wrong guess, -10 for a hint.'}
            </div>
        </div>
    );
}

function PuzzleTypeRenderer(props: {
    type: string;
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (guess: string) => Promise<AttemptResult | undefined>;
    onHint: () => Promise<boolean>;
    loading: boolean;
    hint: string | null;
    hintsRevealed: number;
    canRevealClue: boolean;
    initialEntries?: ProgressEntries | null;
    onProgress?: (entries: ProgressEntries) => void;
    onResetBoard?: () => void;
}) {
    switch (props.type) {
        case 'math':
            return <MathPuzzle {...props} />;
        case 'ladder':
            return <LadderPuzzle {...props} />;
        case 'word-ladder-v2':
            return <WordLadderV2Puzzle {...props} />;
        case 'choice':
            return <ChoicePuzzle {...props} />;
        case 'wordsearch':
            return <WordsearchPuzzle {...props} />;
        case 'order':
            return <OrderPuzzle {...props} />;
        case 'match':
            return <MatchPuzzle {...props} />;
        case 'connections':
            return <ConnectionsPuzzle {...props} />;
        case 'image-tap':
            return <ImageTapPuzzle {...props} />;
        case 'image-order':
            return <ImageOrderPuzzle {...props} />;
        case 'image-word':
            return <ImageWordPuzzle {...props} />;
        case 'numgrid':
            return <NumGridPuzzle {...props} />;
        case 'scrabble':
            return <ScrabblePuzzle {...props} />;
        case 'word-wheel':
            return <WordWheelPuzzle {...props} />;
        case 'countdown':
            return <CountdownPuzzle {...props} />;
        case 'clue-reveal':
            return <ClueRevealPuzzle {...props} />;
        case 'chess':
            return <ChessPuzzle {...props} />;
        case 'crossword':
            return <CrosswordPuzzle {...props} />;
        case 'canvas':
            return <CanvasPuzzle {...props} />;
        case 'number-square':
            return <NumberSquarePuzzle {...props} />;
        case 'word-square':
            return <WordSquarePuzzle {...props} />;
        case 'codeword':
            return <CodewordPuzzle {...props} />;
        case 'sudoku':
            return <SudokuPuzzle {...props} />;
        default:
            return <WordPuzzle {...props} />;
    }
}
