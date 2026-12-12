import Link from 'next/link';
import { api, Puzzle } from '@/lib/api';
import { getUser, getCookieHeader } from '@/lib/auth';
import PageShell from '@/components/ui/PageShell';
import SageHero from '@/components/ui/SageHero';
import { formatPuzzleDate, puzzleTypeLabel } from '@/lib/puzzlePresentation';

const ARCHIVE_PAGE_SIZE = 50;
const ARCHIVE_FILTERS = [
    { status: 'all', label: 'All' },
    { status: 'unsolved', label: 'To play' },
    { status: 'solved', label: 'Solved' },
] as const;

type ArchiveStatus = (typeof ARCHIVE_FILTERS)[number]['status'];

function single(v: string | string[] | undefined) {
    return Array.isArray(v) ? v[0] : v;
}

function pageFromSearchParams(params: Record<string, string | string[] | undefined>) {
    const parsed = Number(single(params.page) ?? '1');
    return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

function statusFromSearchParams(
    params: Record<string, string | string[] | undefined>
): ArchiveStatus {
    const status = single(params.status);

    return status === 'solved' || status === 'unsolved' ? status : 'all';
}

function archiveHref(page: number, status: ArchiveStatus = 'all') {
    const params = new URLSearchParams();
    if (page > 1) params.set('page', String(page));
    if (status !== 'all') params.set('status', status);
    const query = params.toString();

    return query ? `/archive?${query}` : '/archive';
}

function emptyMessage(page: number, status: ArchiveStatus) {
    if (page > 1) return 'No puzzles on this archive page.';
    if (status === 'solved') return 'No solved puzzles yet.';
    if (status === 'unsolved') return 'No unsolved puzzles yet.';
    return 'No past puzzles yet.';
}

export default async function ArchivePage({
    searchParams,
}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
    const [user, cookieHeader] = await Promise.all([getUser(), getCookieHeader()]);
    const params = ((await searchParams) ?? {}) as Record<string, string | string[] | undefined>;
    const page = pageFromSearchParams(params);
    const status = statusFromSearchParams(params);
    const offset = (page - 1) * ARCHIVE_PAGE_SIZE;

    let puzzles: Puzzle[] = [];
    try {
        puzzles = await api.archive.list(cookieHeader, {
            limit: ARCHIVE_PAGE_SIZE + 1,
            offset,
            status,
        });
    } catch {}
    const hasNextPage = puzzles.length > ARCHIVE_PAGE_SIZE;
    const visiblePuzzles = puzzles.slice(0, ARCHIVE_PAGE_SIZE);
    const firstPuzzleNumber = offset + 1;
    const lastPuzzleNumber = offset + visiblePuzzles.length;

    const firstDate = visiblePuzzles[0]?.puzzle_date;
    const lastDate = visiblePuzzles.at(-1)?.puzzle_date;
    const guestDates =
        !user && firstDate && lastDate
            ? await api.account.completedDates(lastDate, firstDate, cookieHeader).catch(() => null)
            : null;
    const guestSolved = new Set(guestDates?.completed_dates);
    const guestGaveUp = new Set(guestDates?.gave_up_dates);
    const rows = visiblePuzzles.map((puzzle) => ({
        puzzle,
        solved: puzzle.solved ?? (guestDates ? guestSolved.has(puzzle.puzzle_date) : null),
        gaveUp: guestGaveUp.has(puzzle.puzzle_date),
    }));
    const solvedCount = rows.filter((row) => row.solved).length;
    const month = firstDate && formatPuzzleDate(firstDate, { month: 'long', year: 'numeric' });
    const lastMonth = lastDate && formatPuzzleDate(lastDate, { month: 'long', year: 'numeric' });

    return (
        <PageShell sage isLoggedIn={!!user}>
            <SageHero title="Archive" testId="title">
                {month && (
                    <p>
                        {month === lastMonth ? (
                            month
                        ) : (
                            <>
                                {lastMonth} – {month}
                            </>
                        )}
                    </p>
                )}
                {status === 'all' && rows.some((row) => row.solved !== null) && (
                    <>
                        <progress
                            className="sage-archive-progress"
                            value={solvedCount}
                            max={rows.length}
                            aria-label="Puzzles solved on this page"
                        />
                        <p>
                            {solvedCount} of {rows.length} shown solved
                        </p>
                    </>
                )}
            </SageHero>
            <nav className="sage-segments" aria-label="Archive filters">
                {ARCHIVE_FILTERS.map((filter) => (
                    <Link
                        key={filter.status}
                        href={archiveHref(1, filter.status)}
                        aria-current={filter.status === status ? 'page' : undefined}
                    >
                        {filter.label}
                    </Link>
                ))}
            </nav>
            {rows.length === 0 ? (
                <p className="sage-caption sage-section">{emptyMessage(page, status)}</p>
            ) : (
                <>
                    <p className="sage-caption sage-section">
                        Showing {status === 'all' ? 'archived' : status} puzzles {firstPuzzleNumber}
                        –{lastPuzzleNumber}
                    </p>
                    <ul className="sage-archive-list">
                        {rows.map(({ puzzle: p, solved, gaveUp }) => (
                            <li key={p.id} data-testid={'archive-row-' + p.id}>
                                <Link
                                    href={'/archive/' + p.id}
                                    data-testid={
                                        solved === true
                                            ? 'archive-solved-' + p.id
                                            : solved === false
                                              ? 'archive-unsolved-' + p.id
                                              : undefined
                                    }
                                >
                                    <time dateTime={p.puzzle_date} className="sage-archive-date">
                                        {formatPuzzleDate(p.puzzle_date, { day: 'numeric' })}
                                        <small>
                                            {formatPuzzleDate(p.puzzle_date, { month: 'short' })}
                                        </small>
                                    </time>
                                    <div className="sage-archive-copy">
                                        <strong>
                                            #{p.puzzle_number ?? p.id}.{' '}
                                            {p.puzzle_name || puzzleTypeLabel(p.puzzle_type)}
                                        </strong>
                                        <div className="sage-caption">
                                            {puzzleTypeLabel(p.puzzle_type)}
                                            {solved === true ? (
                                                <span className="sage-solved">✓ Solved</span>
                                            ) : gaveUp ? (
                                                <span>Gave up</span>
                                            ) : solved === false ? (
                                                <span>To play</span>
                                            ) : null}
                                        </div>
                                    </div>
                                    <span className="sage-chevron" aria-hidden="true">
                                        ›
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {(page > 1 || hasNextPage) && (
                <nav className="sage-between sage-section" aria-label="Archive pages">
                    {page > 1 ? (
                        <Link href={archiveHref(page - 1, status)} className="sage-secondary">
                            Previous
                        </Link>
                    ) : (
                        <span />
                    )}
                    {hasNextPage && (
                        <Link href={archiveHref(page + 1, status)} className="sage-secondary">
                            Next
                        </Link>
                    )}
                </nav>
            )}
        </PageShell>
    );
}
