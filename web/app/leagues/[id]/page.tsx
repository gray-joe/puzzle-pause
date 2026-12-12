import { notFound } from 'next/navigation';
import { api } from '@/lib/api';
import { requireUser, getCookieHeader } from '@/lib/auth';
import PageShell from '@/components/ui/PageShell';
import SageHero from '@/components/ui/SageHero';
import LeagueManage from './LeagueManage';
import LeagueTabs from './LeagueTabs';
import InviteSection from './InviteSection';

export default async function LeaguePage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const user = await requireUser();
    const cookieHeader = await getCookieHeader();

    let league = null;
    try {
        league = await api.leagues.get(Number(id), cookieHeader);
    } catch {
        notFound();
    }

    return (
        <PageShell sage isLoggedIn back={{ href: '/leagues', label: 'Back to leagues' }}>
            <SageHero title={league.name} testId="league-name" eyebrow="League">
                <p data-testid="league-member-count">
                    {league.member_count} member{league.member_count !== 1 ? 's' : ''}
                </p>
            </SageHero>

            <LeagueTabs
                userId={user.id}
                leaderboardToday={league.leaderboard_today}
                leaderboardWeekly={league.leaderboard_weekly}
                leaderboardAlltime={league.leaderboard_alltime}
                tags={league.tags}
            />

            <InviteSection inviteCode={league.invite_code} />

            <LeagueManage leagueId={league.id} isCreator={league.creator_id === user.id} />
        </PageShell>
    );
}
