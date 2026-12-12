import { api } from '@/lib/api';
import { requireAdmin, getCookieHeader } from '@/lib/auth';
import AdminShell, { AdminTable } from '@/app/admin/AdminShell';

export default async function AdminDashboardPage() {
    await requireAdmin();
    const cookieHeader = await getCookieHeader();

    const stats = await api.admin.stats(cookieHeader);

    return (
        <AdminShell title="Admin — Dashboard">
            <AdminTable label="Dashboard metrics">
                <thead>
                    <tr>
                        <th>Metric</th>
                        <th>Count</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td>Puzzles</td>
                        <td>{stats.puzzles}</td>
                    </tr>
                    <tr>
                        <td>Players</td>
                        <td>{stats.players}</td>
                    </tr>
                    <tr>
                        <td>Attempts</td>
                        <td>{stats.attempts}</td>
                    </tr>
                    <tr>
                        <td>Completion events</td>
                        <td>{stats.completion_events}</td>
                    </tr>
                    <tr>
                        <td>Guest completion events</td>
                        <td>{stats.guest_completion_events}</td>
                    </tr>
                    <tr>
                        <td>Auth completion events</td>
                        <td>{stats.auth_completion_events}</td>
                    </tr>
                </tbody>
            </AdminTable>
        </AdminShell>
    );
}
