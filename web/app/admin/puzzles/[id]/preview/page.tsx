import { notFound } from 'next/navigation';
import { api } from '@/lib/api';
import { requireAdmin, getCookieHeader } from '@/lib/auth';
import AdminShell from '@/app/admin/AdminShell';
import PreviewPuzzleShell from './PreviewPuzzleShell';

export default async function AdminPuzzlePreviewPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    await requireAdmin();
    const { id } = await params;
    const cookieHeader = await getCookieHeader();

    let puzzle = null;
    try {
        puzzle = await api.admin.getPuzzle(Number(id), cookieHeader);
    } catch {
        notFound();
    }

    return (
        <AdminShell
            title="Admin — Puzzle Preview"
            back={{ href: `/admin/puzzles/${id}`, label: 'Back to edit' }}
        >
            <PreviewPuzzleShell puzzle={puzzle!} />
        </AdminShell>
    );
}
