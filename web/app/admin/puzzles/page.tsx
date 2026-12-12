import Link from 'next/link';
import { api } from '@/lib/api';
import { requireAdmin, getCookieHeader } from '@/lib/auth';
import { pageFromSearchParams, PageSearchParams } from '@/lib/pagination';
import AdminShell, { AdminTable } from '@/app/admin/AdminShell';
import PaginationControls from '@/components/ui/PaginationControls';
import AdminDeleteBtn from './AdminDeleteBtn';

const ADMIN_PAGE_SIZE = 50;

export default async function AdminPuzzlesPage({
    searchParams,
}: {
    searchParams?: Promise<PageSearchParams>;
}) {
    await requireAdmin();
    const cookieHeader = await getCookieHeader();
    const params = (await searchParams) ?? {};
    const page = pageFromSearchParams(params);
    const offset = (page - 1) * ADMIN_PAGE_SIZE;
    const puzzles = await api.admin.listPuzzles(cookieHeader, {
        limit: ADMIN_PAGE_SIZE + 1,
        offset,
    });
    const hasNextPage = puzzles.length > ADMIN_PAGE_SIZE;
    const visiblePuzzles = puzzles.slice(0, ADMIN_PAGE_SIZE);
    const firstPuzzleNumber = offset + 1;
    const lastPuzzleNumber = offset + visiblePuzzles.length;

    return (
        <AdminShell
            title="Admin — Puzzles"
            actions={
                <Link href="/admin/puzzles/new" className="sage-primary">
                    New puzzle
                </Link>
            }
        >
            {visiblePuzzles.length > 0 ? (
                <p className="sage-admin-range">
                    Showing puzzles {firstPuzzleNumber}-{lastPuzzleNumber}
                </p>
            ) : (
                <p className="sage-admin-range">
                    {page === 1 ? 'No puzzles yet.' : 'No puzzles on this page.'}
                </p>
            )}

            <AdminTable label="Puzzles">
                <thead>
                    <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Name</th>
                        <th>Answer</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {visiblePuzzles.map((p) => (
                        <tr key={p.id}>
                            <td>{p.puzzle_date}</td>
                            <td className="muted">{p.puzzle_type}</td>
                            <td>{p.puzzle_name}</td>
                            <td
                                className="muted"
                                style={{
                                    maxWidth: 120,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                {p.answer}
                            </td>
                            <td className="admin-table-actions">
                                <Link
                                    href={`/admin/puzzles/${p.id}`}
                                    className="sage-admin-row-action"
                                >
                                    edit
                                </Link>
                                <Link
                                    href={`/admin/puzzles/${p.id}/preview`}
                                    className="sage-admin-row-action"
                                >
                                    preview
                                </Link>
                                <AdminDeleteBtn puzzleId={p.id} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </AdminTable>

            <PaginationControls
                basePath="/admin/puzzles"
                params={params}
                page={page}
                hasNextPage={hasNextPage}
            />
        </AdminShell>
    );
}
