'use client';

import { useRouter } from 'next/navigation';
import type { League } from '@/lib/api';

export default function LeaguePicker({ leagues, current }: { leagues: League[]; current: number }) {
    const router = useRouter();
    return (
        <label className="sage-caption">
            Your leagues
            <select
                className="sage-select"
                value={current}
                onChange={(event) => router.push('/leagues?league=' + event.target.value)}
            >
                {leagues.map((league) => (
                    <option key={league.id} value={league.id}>
                        {league.name}
                    </option>
                ))}
            </select>
        </label>
    );
}
