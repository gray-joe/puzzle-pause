import { api } from '@/lib/api';
import { requireAdmin, getCookieHeader } from '@/lib/auth';
import AdminShell from '@/app/admin/AdminShell';
import AttemptForm from './AttemptForm';

export default async function AdminAttemptEditPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    await requireAdmin();
    const { id } = await params;
    const cookieHeader = await getCookieHeader();
    const attempt = await api.admin.getAttempt(Number(id), cookieHeader);

    return (
        <AdminShell
            title={`Edit attempt #${attempt.id}`}
            back={{ href: '/admin/attempts', label: 'Back to attempts' }}
        >
            <p className="sage-admin-range">
                {attempt.user_display_name ?? attempt.user_email} — {attempt.puzzle_date}{' '}
                {attempt.puzzle_name}
            </p>
            <AttemptForm attempt={attempt} />
        </AdminShell>
    );
}
