import Link from 'next/link';
import { api, type AccountStats, type CompletedDatesResponse, type Puzzle } from '@/lib/api';
import { getCookieHeader, getUser } from '@/lib/auth';
import PageShell from '@/components/ui/PageShell';
import SageHero from '@/components/ui/SageHero';
import { formatPuzzleDate, puzzleTypeLabel } from '@/lib/puzzlePresentation';
import TodayPuzzleLink from './TodayPuzzleLink';

export const dynamic = 'force-dynamic';

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

type PageSearchParams = Record<string, string | string[] | undefined>;

type CalendarDay = {
    day: number;
    date: string;
    href?: string;
    muted: boolean;
    selected: boolean;
    completed: boolean;
    gaveUp: boolean;
    future: boolean;
};

function formatDate(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

function formatMonth(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');

    return `${year}-${month}`;
}

function addMonths(date: Date, amount: number) {
    return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function monthHref(date: Date, currentMonthDate: Date) {
    const month = formatMonth(date);

    return month === formatMonth(currentMonthDate) ? '/' : `/?month=${month}`;
}

function dateFromPuzzleDate(puzzleDate?: string) {
    if (!puzzleDate) return new Date();

    const [year, month, day] = puzzleDate.split('-').map(Number);
    if (!year || !month || !day) return new Date();

    return new Date(year, month - 1, day);
}

function monthFromSearchParam(value: string | string[] | undefined, fallbackDate: Date) {
    const monthParam = Array.isArray(value) ? value[0] : value;
    if (!monthParam || !/^\d{4}-\d{2}$/.test(monthParam)) {
        return new Date(fallbackDate.getFullYear(), fallbackDate.getMonth(), 1);
    }

    const [year, month] = monthParam.split('-').map(Number);
    if (!year || !month || month < 1 || month > 12) {
        return new Date(fallbackDate.getFullYear(), fallbackDate.getMonth(), 1);
    }

    return new Date(year, month - 1, 1);
}

function buildCalendarDays(
    calendarMonthDate: Date,
    todayDate: Date,
    completedDates: string[],
    gaveUpDates: string[],
    puzzleHrefs: Record<string, string>
): CalendarDay[] {
    const year = calendarMonthDate.getFullYear();
    const month = calendarMonthDate.getMonth();
    const selectedDate = new Date(
        todayDate.getFullYear(),
        todayDate.getMonth(),
        todayDate.getDate()
    );
    const selectedDateString = formatDate(selectedDate);
    const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPreviousMonth = new Date(year, month, 0).getDate();
    const completedDateSet = new Set(completedDates);
    const gaveUpDateSet = new Set(gaveUpDates);
    const days: CalendarDay[] = [];

    for (let index = firstDay - 1; index >= 0; index -= 1) {
        const dayDate = new Date(year, month - 1, daysInPreviousMonth - index);
        days.push({
            day: dayDate.getDate(),
            date: formatDate(dayDate),
            muted: true,
            selected: false,
            completed: false,
            gaveUp: false,
            future: dayDate > selectedDate,
        });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
        const dayDate = new Date(year, month, day);
        const dateString = formatDate(dayDate);
        const completed = completedDateSet.has(dateString);
        days.push({
            day,
            date: dateString,
            href: dayDate <= selectedDate ? puzzleHrefs[dateString] : undefined,
            muted: false,
            selected: dateString === selectedDateString,
            completed,
            gaveUp: !completed && gaveUpDateSet.has(dateString),
            future: dayDate > selectedDate,
        });
    }

    const nextMonthDays = (7 - (days.length % 7)) % 7;
    for (let day = 1; day <= nextMonthDays; day += 1) {
        const dayDate = new Date(year, month + 1, day);
        days.push({
            day,
            date: formatDate(dayDate),
            muted: true,
            selected: false,
            completed: false,
            gaveUp: false,
            future: dayDate > selectedDate,
        });
    }

    return days;
}

function monthRange(date: Date) {
    const year = date.getFullYear();
    const month = date.getMonth();

    return {
        start: formatDate(new Date(year, month, 1)),
        end: formatDate(new Date(year, month + 1, 0)),
    };
}

async function getTodayPuzzle(cookieHeader?: string): Promise<Puzzle | null> {
    try {
        return await api.puzzle.today(cookieHeader);
    } catch {
        return null;
    }
}

async function getAccountStats(cookieHeader?: string): Promise<AccountStats | null> {
    if (!cookieHeader) return null;

    try {
        const account = await api.account.get(cookieHeader);
        return account.stats;
    } catch {
        return null;
    }
}

async function getCalendarDates(
    cookieHeader: string | undefined,
    calendarDate: Date
): Promise<CompletedDatesResponse> {
    const { start, end } = monthRange(calendarDate);

    try {
        return await api.account.completedDates(start, end, cookieHeader);
    } catch {
        return { completed_dates: [], gave_up_dates: [] };
    }
}

async function getCalendarPuzzleHrefs(
    cookieHeader: string | undefined,
    calendarDate: Date,
    todayPuzzle: Puzzle | null
): Promise<Record<string, string>> {
    const { start, end } = monthRange(calendarDate);
    const hrefs: Record<string, string> = {};

    if (todayPuzzle?.puzzle_date) {
        hrefs[todayPuzzle.puzzle_date] = '/puzzle';
    }

    try {
        const calendarPuzzles = await api.puzzle.calendar(start, end, cookieHeader);
        for (const calendarPuzzle of calendarPuzzles) {
            hrefs[calendarPuzzle.puzzle_date] = `/archive/${calendarPuzzle.id}`;
        }
    } catch {
        return hrefs;
    }

    if (todayPuzzle?.puzzle_date) {
        hrefs[todayPuzzle.puzzle_date] = '/puzzle';
    }

    return hrefs;
}

export default async function Home({ searchParams }: { searchParams?: Promise<PageSearchParams> }) {
    const params = (await searchParams) ?? {};
    const [user, cookieHeader] = await Promise.all([getUser(), getCookieHeader()]);
    const [puzzle, stats] = await Promise.all([
        getTodayPuzzle(cookieHeader),
        user ? getAccountStats(cookieHeader) : Promise.resolve(null),
    ]);
    const isAdmin = user
        ? (process.env.ADMIN_EMAILS ?? '')
              .split(',')
              .map((e) => e.trim().toLowerCase())
              .includes(user.email.toLowerCase())
        : false;
    const todayDate = dateFromPuzzleDate(puzzle?.puzzle_date);
    const calendarDate = monthFromSearchParam(params.month, todayDate);
    const monthName = calendarDate.toLocaleString('en-GB', { month: 'long', year: 'numeric' });
    const previousMonthHref = monthHref(addMonths(calendarDate, -1), todayDate);
    const nextMonthHref = monthHref(addMonths(calendarDate, 1), todayDate);
    const [calendarDates, puzzleHrefs] = await Promise.all([
        getCalendarDates(cookieHeader, calendarDate),
        getCalendarPuzzleHrefs(cookieHeader, calendarDate, puzzle),
    ]);
    const calendarDays = buildCalendarDays(
        calendarDate,
        todayDate,
        calendarDates.completed_dates,
        calendarDates.gave_up_dates,
        puzzleHrefs
    );

    const canGoForward = formatMonth(calendarDate) < formatMonth(todayDate);

    return (
        <PageShell sage isAdmin={isAdmin} isLoggedIn={!!user}>
            <div data-testid="landing-page">
                {puzzle ? (
                    <SageHero
                        title={puzzle.puzzle_name || puzzleTypeLabel(puzzle.puzzle_type)}
                        eyebrow={
                            <>
                                Today<span aria-hidden="true">·</span>
                                <time dateTime={puzzle.puzzle_date}>
                                    {formatPuzzleDate(puzzle.puzzle_date, {
                                        weekday: 'short',
                                        day: 'numeric',
                                        month: 'short',
                                    })}
                                </time>
                            </>
                        }
                    >
                        {puzzle.puzzle_type === 'word-ladder-v2' && (
                            <p>
                                {puzzle.question
                                    .split(',')
                                    .map((word) => word.trim().toUpperCase())
                                    .join(' → ')}
                            </p>
                        )}
                        <div className="sage-actions">
                            <TodayPuzzleLink
                                puzzle={puzzle}
                                userId={user?.id ?? null}
                            />
                        </div>
                    </SageHero>
                ) : (
                    <SageHero title="Puzzle Pause">
                        <p>Today’s puzzle is unavailable.</p>
                    </SageHero>
                )}

                <section
                    className="sage-calendar"
                    aria-labelledby="calendar-month"
                    data-testid="landing-calendar"
                >
                    <div className="sage-between sage-calendar-heading">
                        <h2 id="calendar-month">{monthName}</h2>
                        <div className="sage-flex">
                            <Link
                                href={previousMonthHref}
                                className="sage-secondary"
                                aria-label="Previous month"
                            >
                                ‹
                            </Link>
                            {canGoForward ? (
                                <Link
                                    href={nextMonthHref}
                                    className="sage-secondary"
                                    aria-label="Next month"
                                >
                                    ›
                                </Link>
                            ) : (
                                <button
                                    type="button"
                                    className="sage-secondary"
                                    aria-label="Next month"
                                    disabled
                                >
                                    ›
                                </button>
                            )}
                        </div>
                    </div>
                    <p className="sage-caption sage-calendar-count">
                        {calendarDates.completed_dates.length} solved this month
                    </p>
                    <div className="sage-calendar-grid sage-weekdays" aria-hidden="true">
                        {WEEKDAY_LABELS.map((label) => (
                            <span key={label}>{label}</span>
                        ))}
                    </div>
                    <div className="sage-calendar-grid">
                        {calendarDays.map((day) => {
                            const state = day.completed
                                ? 'completed'
                                : day.gaveUp
                                  ? 'gave up'
                                  : day.future
                                    ? 'future'
                                    : day.href
                                      ? 'not completed'
                                      : 'unavailable';
                            const mark = (
                                <span
                                    className="sage-day-mark"
                                    data-testid={
                                        day.muted || day.future
                                            ? undefined
                                            : day.completed
                                              ? 'landing-completed-day'
                                              : day.gaveUp
                                                ? 'landing-gave-up-day'
                                                : 'landing-incomplete-day'
                                    }
                                >
                                    {day.day}
                                    {day.completed && (
                                        <span className="sage-day-indicator" aria-hidden="true">
                                            ✓
                                        </span>
                                    )}
                                    {day.gaveUp && (
                                        <span className="sage-day-indicator" aria-hidden="true">
                                            ×
                                        </span>
                                    )}
                                </span>
                            );
                            const className = [
                                'sage-day',
                                day.href && 'sage-day-playable',
                                day.selected && 'sage-day-today',
                                day.completed && 'sage-day-solved',
                                day.gaveUp && 'sage-day-gave-up',
                                day.muted && 'sage-day-adjacent',
                            ]
                                .filter(Boolean)
                                .join(' ');
                            return (
                                <div
                                    key={day.date}
                                    className={className}
                                    data-testid={day.selected ? 'landing-selected-day' : undefined}
                                >
                                    {day.href ? (
                                        <Link
                                            href={day.href}
                                            aria-label={day.date + ', ' + state}
                                            aria-current={day.selected ? 'date' : undefined}
                                        >
                                            {mark}
                                        </Link>
                                    ) : (
                                        <span
                                            aria-label={
                                                day.muted ? undefined : day.date + ', ' + state
                                            }
                                        >
                                            {mark}
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    <div className="sage-calendar-key sage-caption">
                        <span>
                            <i className="sage-key-today" aria-hidden="true" />
                            Today
                        </span>
                        <span>
                            <i className="sage-key-solved" aria-hidden="true">
                                ✓
                            </i>
                            Solved
                        </span>
                        <span>
                            <i className="sage-key-play" aria-hidden="true" />
                            To play
                        </span>
                        {calendarDays.some((day) => day.gaveUp) && (
                            <span>
                                <i className="sage-key-gave-up" aria-hidden="true">
                                    ×
                                </i>
                                Gave up
                            </span>
                        )}
                    </div>
                </section>

                <section className="sage-landing-stats sage-section" aria-label="Puzzle stats">
                    {stats ? (
                        <dl className="sage-metrics">
                            <div>
                                <dt>Day streak</dt>
                                <dd data-testid="landing-streak">{stats.streak}</dd>
                            </div>
                            <div>
                                <dt>Puzzles solved</dt>
                                <dd data-testid="landing-solved">{stats.puzzles_solved}</dd>
                            </div>
                        </dl>
                    ) : (
                        <div data-testid="landing-login-prompt">
                            <p className="sage-caption">
                                Log in to track your streak and puzzles solved.
                            </p>
                            <Link
                                href="/login"
                                className="sage-secondary"
                                data-testid="landing-login-link"
                            >
                                Log in for stats
                            </Link>
                        </div>
                    )}
                </section>
            </div>
        </PageShell>
    );
}
