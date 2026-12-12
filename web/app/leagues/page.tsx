import Link from 'next/link';
import { api } from '@/lib/api';
import { requireUser, getCookieHeader } from '@/lib/auth';
import PageShell from '@/components/ui/PageShell';
import SageHero from '@/components/ui/SageHero';
import LeagueActions from './LeagueActions';
import LeaguePicker from './LeaguePicker';
import InviteSection from './[id]/InviteSection';
import LeagueTabs from './[id]/LeagueTabs';

export default async function LeaguesPage({
    searchParams,
}: {
    searchParams?: Promise<{ league?: string | string[] }>;
}) {
    const [user, cookieHeader, params] = await Promise.all([
        requireUser(),
        getCookieHeader(),
        searchParams,
    ]);
    const leagues = await api.leagues.list(cookieHeader).catch(() => []);
    const requested = Number(params?.league);
    const selected = leagues.find((league) => league.id === requested) ?? leagues[0];
    const standings = selected
        ? await api.leagues.get(selected.id, cookieHeader).catch(() => null)
        : null;

    return (
        <PageShell sage isLoggedIn>
            <SageHero title="Leagues" testId="title">
                <LeagueActions />
            </SageHero>
            {selected && (
                <section aria-label="League standings">
                    <LeaguePicker leagues={leagues} current={selected.id} />
                    {standings ? (
                        <>
                            <div className="sage-between sage-section">
                                <Link href={'/leagues/' + selected.id} className="sage-secondary">
                                    League details
                                </Link>
                                <InviteSection inviteCode={standings.invite_code} collapsed />
                            </div>
                            <LeagueTabs
                                key={selected.id}
                                userId={user.id}
                                initialPeriod="weekly"
                                leaderboardToday={standings.leaderboard_today}
                                leaderboardWeekly={standings.leaderboard_weekly}
                                leaderboardAlltime={standings.leaderboard_alltime}
                                tags={standings.tags}
                            />
                        </>
                    ) : (
                        <p className="sage-caption">Standings are unavailable.</p>
                    )}
                </section>
            )}
            {leagues.length === 0 ? (
                <p className="sage-caption" data-testid="no-leagues">
                    You’re not in any leagues yet.
                </p>
            ) : (
                <section className="sage-section" aria-label="League summary">
                    <table className="sage-leaderboard" data-testid="league-list">
                        <thead>
                            <tr>
                                <th scope="col">League</th>
                                <th scope="col">Rank</th>
                                <th scope="col">Points</th>
                            </tr>
                        </thead>
                        <tbody>
                            {leagues.map((league) => (
                                <tr key={league.id} data-testid={'league-row-' + league.id}>
                                    <td>
                                        <Link href={'/leagues/' + league.id}>{league.name}</Link>
                                    </td>
                                    <td>{league.user_rank ?? '—'}</td>
                                    <td>{league.user_score}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            )}
        </PageShell>
    );
}
