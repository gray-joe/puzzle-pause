'use client';

import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

export default function AdminDeleteBtn({ puzzleId }: { puzzleId: number }) {
    const router = useRouter();

    async function handleDelete() {
        if (!confirm('Delete this puzzle?')) return;
        try {
            await api.admin.deletePuzzle(puzzleId);
            router.refresh();
        } catch (err: any) {
            alert(err.message ?? 'Failed to delete');
        }
    }

    return (
        <button type="button" className="sage-admin-row-action sage-danger" onClick={handleDelete}>
            delete
        </button>
    );
}
