import type { Metadata } from 'next';
import PageShell from '@/components/ui/PageShell';
import SageHero from '@/components/ui/SageHero';
import { getUser } from '@/lib/auth';

export const metadata: Metadata = {
    title: 'How to Play',
    description: 'How each Puzzle Pause puzzle type works.',
};

const PUZZLE_TYPES: { name: string; description: string }[] = [
    { name: 'Word', description: 'A word-based question or riddle. Type your answer.' },
    { name: 'Math', description: 'A math riddle or equation. Type the numeric answer.' },
    {
        name: 'Word Ladder (Classic)',
        description:
            'A chain of words where each step changes one letter from the last. Fill in the blanked-out words in the chain.',
    },
    {
        name: 'Word Ladder',
        description:
            'You are given a start word and an end word of the same length. Build your own chain of words, changing one letter at a time, until you reach the end word. Each guess is checked Wordle-style against the target.',
    },
    {
        name: 'Multiple Choice',
        description: 'A prompt with several options. Pick the correct one.',
    },
    {
        name: 'Word Search',
        description: 'Find the hidden word (or words) in a grid of letters.',
    },
    {
        name: 'Put in Order',
        description: 'Drag a list of items into the correct order.',
    },
    {
        name: 'Match Pairs',
        description: 'Match each item on the left with its correct partner on the right.',
    },
    {
        name: 'Connections',
        description:
            'Sort a grid of items into hidden groups that share something in common. Each group you reveal as a hint costs points.',
    },
    {
        name: 'Image Tap',
        description: 'Tap the correct spot on an image.',
    },
    {
        name: 'Image Order',
        description: 'Drag a set of images into the correct order.',
    },
    {
        name: 'Image Word',
        description: 'Type the word for what is shown in an image.',
    },
    {
        name: 'Number Grid',
        description:
            'Work out the pattern in a grid of numbers and fill in the one that is missing.',
    },
    {
        name: 'Scrabble',
        description:
            'Given a rack of letters and a board with letter/word score multipliers, work out the highest-scoring word you can play and enter it with its score, e.g. "mask 10".',
    },
    {
        name: 'Word Wheel',
        description:
            'Letters are arranged around one or more wheels. Find the hidden word spelled out by letters on each wheel.',
    },
    {
        name: 'Countdown',
        description:
            'Use the given numbers and operators to reach the target number, like the Countdown numbers game.',
    },
    {
        name: 'Clue Reveal',
        description:
            'Guess who or what is being described. One clue is free; revealing extra clues costs points.',
    },
    {
        name: 'Chess',
        description: 'Find the correct move in the given chess position.',
    },
    {
        name: 'Crossword',
        description:
            'Fill the grid using the across and down clues, then submit the completed grid.',
    },
    {
        name: 'Canvas',
        description: 'Work out what the drawing shows and type your answer.',
    },
    {
        name: 'Number Square',
        description:
            'Fill in the missing numbers so that every row and column adds up to the total shown at its end, following the operators between the numbers.',
    },
    {
        name: 'Word Square',
        description:
            'Fill a square grid so that each row spells the same word as the column with the same number.',
    },
    {
        name: 'Codeword',
        description:
            'Every number in the grid stands for a letter. Crack the code, using the letters given to start you off.',
    },
    {
        name: 'Sudoku',
        description:
            'Fill the 9×9 grid so every row, column and 3×3 box contains the digits 1 to 9.',
    },
];

export default async function HowToPlayPage() {
    const user = await getUser();

    return (
        <PageShell sage variant="reading" isLoggedIn={!!user}>
            <SageHero title="How to Play" />
            <article className="sage-reading">
                <p>
                    Every day there&apos;s a new puzzle, drawn from one of the types below. Solve it
                    as quickly as you can, with as few wrong guesses and hints as possible.
                </p>

                <nav className="sage-actions sage-guide-nav" aria-label="On this page">
                    <a href="#scoring" className="sage-secondary">
                        Scoring
                    </a>
                    <a href="#saved-progress" className="sage-secondary">
                        Saved progress
                    </a>
                    <a href="#puzzle-types" className="sage-secondary">
                        Puzzle types
                    </a>
                </nav>
                <h2 id="scoring">Scoring</h2>
                <p>
                    Solve within 10 minutes for 100 points, 15 minutes for 90, 30 minutes for 75, or
                    60 minutes for 50. Each wrong guess costs 5 points, and each hint costs 10
                    points. Archived puzzles score the same way, with a further 10 point deduction.
                </p>

                <h2 id="saved-progress">Saved progress</h2>
                <p>
                    Sudoku, Crossword and Codeword save your entries automatically. Guests can
                    resume in the same browser; when logged in, progress also syncs to your account
                    so you can continue on another device. If account sync is unavailable, entries
                    are kept on this device and sync can be retried when connected. Leaving a puzzle
                    does not pause its scoring timer. Find older puzzles in the archive to continue
                    them.
                </p>
                <p>
                    Match Pairs and Word Ladder also save progress in this browser for guests and
                    signed-in players. These drafts are local to this device.
                </p>
                <p>
                    Clearing browser data removes local saves. Guest and account saves are separate,
                    so log in before starting if you want cross-device progress.
                </p>

                <h2 id="puzzle-types">Puzzle types</h2>
                <dl className="sage-guide-types">
                    {PUZZLE_TYPES.map((type) => (
                        <div key={type.name}>
                            <dt>{type.name}</dt>
                            <dd>{type.description}</dd>
                        </div>
                    ))}
                </dl>
            </article>
        </PageShell>
    );
}
