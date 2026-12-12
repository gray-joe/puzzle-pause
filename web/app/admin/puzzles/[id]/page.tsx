import Link from 'next/link';
import { api } from '@/lib/api';
import { requireAdmin, getCookieHeader } from '@/lib/auth';
import AdminShell from '@/app/admin/AdminShell';
import PuzzleForm from './PuzzleForm';

export default async function AdminPuzzleEditPage({ params }: { params: Promise<{ id: string }> }) {
    await requireAdmin();
    const { id } = await params;
    const cookieHeader = await getCookieHeader();

    const isNew = id === 'new';
    let puzzle = null;
    if (!isNew) {
        try {
            puzzle = await api.admin.getPuzzle(Number(id), cookieHeader);
        } catch {}
    }

    return (
        <AdminShell
            title={isNew ? 'New puzzle' : `Edit puzzle${puzzle ? ' · ' + puzzle.puzzle_date : ''}`}
            back={{ href: '/admin/puzzles', label: 'Back to puzzles' }}
            actions={
                !isNew &&
                puzzle && (
                    <Link href={`/admin/puzzles/${id}/preview`} className="sage-secondary">
                        Preview
                    </Link>
                )
            }
        >
            <PuzzleForm puzzle={puzzle ?? undefined} />
        </AdminShell>
    );
}
