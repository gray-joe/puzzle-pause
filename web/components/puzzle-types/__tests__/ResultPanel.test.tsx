import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ResultPanel from '../ResultPanel';
import { api, Puzzle, AttemptDetail } from '@/lib/api';

const push = vi.fn();

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push }),
}));

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    push.mockReset();
});

function makePuzzle(overrides: Partial<Puzzle> = {}): Puzzle {
    return {
        id: 1,
        puzzle_date: '2026-01-01',
        puzzle_type: 'word',
        puzzle_name: 'Test',
        question: 'What is the word?',
        hint: null,
        has_hint: false,
        puzzle_number: 1,
        ...overrides,
    };
}

function makeAttempt(overrides: Partial<AttemptDetail> = {}): AttemptDetail {
    return {
        solved: true,
        score: 100,
        incorrect_guesses: 0,
        hint_used: 0,
        completed_at: '2026-01-01T10:05:00Z',
        opened_at: '2026-01-01T10:00:00Z',
        ...overrides,
    };
}

describe('result summary', () => {
    it.each([false, true])(
        'shows score and duration before the answer, with one guest login CTA (archive %s)',
        (isArchive) => {
            render(
                <ResultPanel
                    puzzle={makePuzzle()}
                    attempt={makeAttempt()}
                    answer="hello"
                    isArchive={isArchive}
                    isLoggedIn={false}
                />
            );
            const score = screen.getByTestId('result-score');
            const duration = screen.getByTestId('result-duration');
            const answer = screen.getByTestId('result-answer');
            expect(
                score.compareDocumentPosition(answer) & Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
            expect(
                duration.compareDocumentPosition(answer) & Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
            expect(screen.getAllByRole('link', { name: /Log in/ })).toHaveLength(1);
            expect(screen.getByTestId('another-puzzle-btn')).toHaveTextContent(
                'Play another puzzle'
            );
        }
    );

    it.each([null, 'invalid'])('omits elapsed time when opened_at is %s', (opened_at) => {
        render(
            <ResultPanel
                puzzle={makePuzzle()}
                attempt={makeAttempt({ opened_at })}
                answer="hello"
            />
        );
        expect(screen.queryByTestId('result-duration')).not.toBeInTheDocument();
    });

    it('shows the solution for a guest solve with no saved score', () => {
        render(
            <ResultPanel
                puzzle={makePuzzle()}
                attempt={makeAttempt({ score: null })}
                answer="hello"
            />
        );

        expect(screen.getByTestId('result-score')).toHaveTextContent('Solved');
        expect(screen.getByTestId('result-answer')).toHaveTextContent('hello');
        expect(screen.queryByText('points')).not.toBeInTheDocument();
    });
});

describe('word ladder v2 result display', () => {
    const puzzle = makePuzzle({ puzzle_type: 'word-ladder-v2', question: 'cold, warm' });

    it('shows an example shortest route separately from the submitted answer', () => {
        render(
            <ResultPanel
                puzzle={puzzle}
                attempt={makeAttempt()}
                answer="cord, card, ward"
                submittedAnswer="cord, word, worm"
            />
        );
        expect(screen.getByTestId('result-answer')).toHaveTextContent(
            'Example shortest route: cord, card, ward'
        );
        expect(screen.getByTestId('result-your-answer')).toHaveTextContent(
            'Your answer: cord, word, worm'
        );
        expect(screen.queryByText(/The shortest route was/)).not.toBeInTheDocument();
    });

    it('shows only the example route when the player gave up', () => {
        render(
            <ResultPanel
                puzzle={puzzle}
                attempt={makeAttempt({ solved: false, gave_up: true })}
                answer="cord, card, ward"
            />
        );
        expect(screen.getByTestId('result-answer')).toHaveTextContent('Example shortest route:');
        expect(screen.queryByTestId('result-your-answer')).not.toBeInTheDocument();
        expect(screen.queryByText('Congratulations!')).not.toBeInTheDocument();
    });
});

describe('connections result display', () => {
    const connectionsPuzzle = makePuzzle({
        puzzle_type: 'connections',
        question: JSON.stringify({
            prompt: 'Group these:',
            items: ['Cobra', 'Mamba', 'Java', 'Ruby'],
            categories: ['Snakes', 'Languages'],
        }),
    });

    it('shows category names and their items', () => {
        render(
            <ResultPanel
                puzzle={connectionsPuzzle}
                attempt={makeAttempt()}
                answer="0,1|2,3"
                isLoggedIn={false}
            />
        );
        expect(screen.getByTestId('result-answer')).toHaveTextContent('Snakes');
        expect(screen.getByTestId('result-answer')).toHaveTextContent('Languages');
        expect(screen.getByTestId('result-answer')).toHaveTextContent('Cobra');
        expect(screen.getByTestId('result-answer')).toHaveTextContent('Mamba');
        expect(screen.getByTestId('result-answer')).toHaveTextContent('Java');
        expect(screen.getByTestId('result-answer')).toHaveTextContent('Ruby');
    });

    it("does not show the generic 'correct answer was' text", () => {
        render(
            <ResultPanel
                puzzle={connectionsPuzzle}
                attempt={makeAttempt()}
                answer="0,1|2,3"
                isLoggedIn={false}
            />
        );
        expect(screen.queryByText(/correct answer was/)).not.toBeInTheDocument();
    });

    it('falls back to Group N labels if categories missing from question', () => {
        const strippedPuzzle = makePuzzle({
            puzzle_type: 'connections',
            question: JSON.stringify({
                prompt: 'Group these:',
                items: ['Cobra', 'Mamba', 'Java', 'Ruby'],
            }),
        });
        render(
            <ResultPanel
                puzzle={strippedPuzzle}
                attempt={makeAttempt()}
                answer="0,1|2,3"
                isLoggedIn={false}
            />
        );
        expect(screen.getByTestId('result-answer')).toHaveTextContent('Group 1');
        expect(screen.getByTestId('result-answer')).toHaveTextContent('Group 2');
    });
});

describe('result summary', () => {
    it.each([false, true])(
        'puts score and duration before the solution (logged in: %s)',
        (isLoggedIn) => {
            render(
                <ResultPanel
                    puzzle={makePuzzle()}
                    attempt={makeAttempt()}
                    answer="hello"
                    isLoggedIn={isLoggedIn}
                />
            );
            expect(screen.getByTestId('result-duration')).toHaveTextContent('Solved in: 5m');
            expect(
                screen
                    .getByTestId('result-score')
                    .compareDocumentPosition(screen.getByTestId('result-answer')) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
            expect(screen.queryAllByRole('link', { name: /Log in/i })).toHaveLength(
                isLoggedIn ? 0 : 1
            );
        }
    );

    it('does not show a duration when timestamps are unavailable', () => {
        render(
            <ResultPanel
                puzzle={makePuzzle()}
                attempt={makeAttempt({ opened_at: undefined })}
                answer="hello"
            />
        );
        expect(screen.queryByTestId('result-duration')).not.toBeInTheDocument();
    });

    it('labels give-up duration as time spent rather than a solve', () => {
        render(
            <ResultPanel
                puzzle={makePuzzle()}
                attempt={makeAttempt({ solved: false, gave_up: true, score: 0 })}
                answer="hello"
            />
        );
        expect(screen.getByTestId('result-duration')).toHaveTextContent('Time spent: 5m');
        expect(screen.getByTestId('result-score')).toHaveTextContent('Gave up');
    });
});

describe('time bonus display', () => {
    it.each([
        ['2026-10-20T08:26:33.000000', '2026-10-20T08:30:53Z'],
        ['2026-10-20T08:26:33Z', '2026-10-20T08:30:53.000000'],
        ['2026-10-20T10:26:33+02:00', '2026-10-20T08:30:53Z'],
    ])('awards the under-10-minute bracket for a 4m20s solve (%s)', (opened_at, completed_at) => {
        vi.stubEnv('TZ', 'Pacific/Auckland');
        try {
            render(
                <ResultPanel
                    puzzle={makePuzzle({ puzzle_type: 'sudoku' })}
                    attempt={makeAttempt({ opened_at, completed_at })}
                    answer={null}
                    isLoggedIn={true}
                />
            );
            expect(screen.getByText(/Time bonus:/)).toHaveTextContent('100 pts (under 10 mins)');
            expect(screen.getByText(/Completed:/)).toHaveTextContent('2026-10-20 08:30:53');
            expect(screen.getByText(/Final score:/)).toHaveTextContent('100 pts');
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it('does not classify invalid timestamps as a solve over 60 minutes', () => {
        render(
            <ResultPanel
                puzzle={makePuzzle()}
                attempt={makeAttempt({ opened_at: 'invalid' })}
                answer={null}
                isLoggedIn={true}
            />
        );
        expect(screen.queryByText(/Time bonus:/)).not.toBeInTheDocument();
    });
});

describe('hint penalty display', () => {
    it('shows 0 pts when no hints used', () => {
        render(
            <ResultPanel
                puzzle={makePuzzle()}
                attempt={makeAttempt({ hint_used: 0 })}
                answer="hello"
                isLoggedIn={true}
            />
        );
        expect(screen.getByText(/Hints:/)).toHaveTextContent('0 pts');
    });

    it('shows -10 for one hint', () => {
        render(
            <ResultPanel
                puzzle={makePuzzle()}
                attempt={makeAttempt({ hint_used: 1 })}
                answer="hello"
                isLoggedIn={true}
            />
        );
        expect(screen.getByText(/Hints:/)).toHaveTextContent('-10 pts');
    });

    it('shows -30 for three hints', () => {
        render(
            <ResultPanel
                puzzle={makePuzzle()}
                attempt={makeAttempt({ hint_used: 3 })}
                answer="hello"
                isLoggedIn={true}
            />
        );
        expect(screen.getByText(/Hints:/)).toHaveTextContent('-30 pts');
    });
});

describe('archive penalty display', () => {
    it('shows the archive deduction for logged-in archive results', () => {
        render(
            <ResultPanel
                puzzle={makePuzzle()}
                attempt={makeAttempt({ score: 90 })}
                answer="hello"
                isArchive={true}
                isLoggedIn={true}
            />
        );
        expect(screen.getByText(/Archive puzzle:/)).toHaveTextContent('-10 pts');
    });
});

describe('explanation display', () => {
    it('shows puzzle explanation when provided', () => {
        render(
            <ResultPanel
                puzzle={makePuzzle({ explanation: 'Use the first letters to spell hello.' })}
                attempt={makeAttempt()}
                answer="hello"
                isLoggedIn={false}
            />
        );

        expect(screen.getByTestId('result-explanation')).toHaveTextContent(
            'Use the first letters to spell hello.'
        );
    });

    it('hides puzzle explanation when omitted', () => {
        render(
            <ResultPanel
                puzzle={makePuzzle({ explanation: null })}
                attempt={makeAttempt()}
                answer="hello"
                isLoggedIn={false}
            />
        );

        expect(screen.queryByTestId('result-explanation')).not.toBeInTheDocument();
    });
});

describe('another puzzle button', () => {
    it('opens a random uncompleted archive puzzle', async () => {
        vi.spyOn(api.archive, 'randomUncompleted').mockResolvedValue({ puzzle_id: 42 });
        render(
            <ResultPanel
                puzzle={makePuzzle()}
                attempt={makeAttempt()}
                answer="hello"
                isLoggedIn={true}
            />
        );

        const button = screen.getByTestId('another-puzzle-btn');
        expect(button).toHaveTextContent('Play another puzzle');
        expect(button).toHaveAccessibleName(/random, uncompleted puzzle/);

        await userEvent.click(button);

        expect(api.archive.randomUncompleted).toHaveBeenCalledOnce();
        expect(push).toHaveBeenCalledWith('/archive/42');
    });

    it('explains when every puzzle has been completed', async () => {
        vi.spyOn(api.archive, 'randomUncompleted').mockResolvedValue({ puzzle_id: null });
        render(
            <ResultPanel
                puzzle={makePuzzle()}
                attempt={makeAttempt()}
                answer="hello"
                isLoggedIn={true}
            />
        );

        await userEvent.click(screen.getByTestId('another-puzzle-btn'));

        expect(screen.getByTestId('another-puzzle-error')).toHaveTextContent(
            'You have completed every available puzzle.'
        );
        expect(push).not.toHaveBeenCalled();
    });
});
