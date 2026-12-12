import { api } from '@/lib/api';
import { getUser, getCookieHeader } from '@/lib/auth';
import PageShell from '@/components/ui/PageShell';
import SageHero from '@/components/ui/SageHero';
import PuzzleActions from './PuzzleActions';

export default async function PuzzlePage() {
    const [user, cookieHeader] = await Promise.all([getUser(), getCookieHeader()]);

    let puzzle = null;
    let error = null;
    try {
        puzzle = await api.puzzle.today(cookieHeader);
    } catch (e: any) {
        error = e.status === 404 ? 'No puzzle is available today.' : 'Failed to load puzzle.';
    }

    const isAdmin = user
        ? (process.env.ADMIN_EMAILS ?? '')
              .split(',')
              .map((e) => e.trim().toLowerCase())
              .includes(user.email.toLowerCase())
        : false;

    return (
        <PageShell
            sage
            game
            back={{ href: '/', label: 'Calendar' }}
            isAdmin={isAdmin}
            isLoggedIn={!!user}
        >
            {error ? (
                <SageHero title="Daily Puzzle" testId="title">
                    <p data-testid="puzzle-box">{error}</p>
                </SageHero>
            ) : puzzle ? (
                <PuzzleActions puzzle={puzzle} isLoggedIn={!!user} userId={user?.id ?? null} />
            ) : null}
        </PageShell>
    );
}
