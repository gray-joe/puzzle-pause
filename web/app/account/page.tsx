import { api } from '@/lib/api';
import { requireUser, getCookieHeader } from '@/lib/auth';
import PageShell from '@/components/ui/PageShell';
import AccountActions from './AccountActions';

export default async function AccountPage() {
    await requireUser();
    const cookieHeader = await getCookieHeader();
    const account = await api.account.get(cookieHeader);
    const stats = account.stats;

    const isAdmin = (process.env.ADMIN_EMAILS ?? '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .includes(account.email.toLowerCase());

    const scores = [
        ['Today', stats.today_score ?? '—', 'today'],
        ['This week', stats.weekly_total, 'weekly'],
        ['All time', stats.alltime_total, 'alltime'],
        ['Average score', stats.average_score.toFixed(0), 'average'],
    ] as const;

    return (
        <PageShell sage isAdmin={isAdmin} isLoggedIn>
            <AccountActions displayName={account.display_name ?? ''} email={account.email}>
                <section className="sage-section" aria-labelledby="account-progress">
                    <h2 id="account-progress">Puzzle progress</h2>
                    <dl className="sage-metrics">
                        <div>
                            <dt>Solved</dt>
                            <dd data-testid="stat-solved">{stats.puzzles_solved}</dd>
                        </div>
                        <div>
                            <dt>Current streak</dt>
                            <dd data-testid="stat-streak">
                                {stats.streak
                                    ? `${stats.streak} ${stats.streak === 1 ? 'day' : 'days'}`
                                    : '0'}
                            </dd>
                        </div>
                    </dl>
                    <table className="sage-score-table" data-testid="stats-table">
                        <tbody>
                            {scores.map(([label, value, key]) => (
                                <tr key={key}>
                                    <th scope="row">{label}</th>
                                    <td data-testid={`stat-${key}`}>{value}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {stats.percentile !== null && (
                        <p className="sage-solved" data-testid="stat-percentile">
                            Top {stats.percentile}% of players
                        </p>
                    )}
                </section>
            </AccountActions>
        </PageShell>
    );
}
