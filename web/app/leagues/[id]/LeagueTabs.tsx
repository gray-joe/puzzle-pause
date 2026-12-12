'use client';

import { useState } from 'react';
import { LeaderboardEntry, LeagueTags } from '@/lib/api';

const TAG_LABELS: Record<string, string> = {
    guesser: 'The Guesser',
    one_shotter: 'The One Shotter',
    early_riser: 'The Early Riser',
    hint_lover: 'The Hint Lover',
};

type Tab = 'daily' | 'weekly' | 'alltime';

const TABS: { key: Tab; label: string }[] = [
    { key: 'daily', label: 'Daily' },
    { key: 'weekly', label: 'Weekly' },
    { key: 'alltime', label: 'All Time' },
];

export default function LeagueTabs({
    leaderboardToday,
    leaderboardWeekly,
    leaderboardAlltime,
    tags,
    userId,
    initialPeriod = 'daily',
}: {
    leaderboardToday: LeaderboardEntry[];
    leaderboardWeekly: LeaderboardEntry[];
    leaderboardAlltime: LeaderboardEntry[];
    tags: LeagueTags;
    userId: number;
    initialPeriod?: Tab;
}) {
    const [active, setActive] = useState<Tab>(initialPeriod);

    const boards: Record<Tab, LeaderboardEntry[]> = {
        daily: leaderboardToday,
        weekly: leaderboardWeekly,
        alltime: leaderboardAlltime,
    };

    const entries = boards[active];

    // Build a map of user_id → list of tag labels for the active user
    const userTags: Record<number, string[]> = {};
    for (const [key, entry] of Object.entries(tags)) {
        if (entry) {
            if (!userTags[entry.user_id]) userTags[entry.user_id] = [];
            userTags[entry.user_id].push(TAG_LABELS[key] ?? key);
        }
    }

    return (
        <div data-testid="leaderboard-active" className="sage-section">
            <div className="sage-segments" role="group" aria-label="Leaderboard period">
                {TABS.map((tab) => (
                    <button
                        key={tab.key}
                        data-testid={`leaderboard-tab-${tab.key}`}
                        type="button"
                        aria-pressed={active === tab.key}
                        onClick={() => setActive(tab.key)}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {entries.length === 0 ? (
                <p className="sage-caption">No scores yet.</p>
            ) : (
                <table className="sage-leaderboard" aria-label="League leaderboard">
                    <thead>
                        <tr>
                            <th scope="col">Rank</th>
                            <th scope="col">Player</th>
                            <th scope="col">Points</th>
                        </tr>
                    </thead>
                    <tbody>
                        {entries.map((e) => (
                            <tr
                                key={e.user_id}
                                className={e.user_id === userId ? 'sage-rank-you' : undefined}
                            >
                                <td className="muted">{e.rank}</td>
                                <td>
                                    {e.display_name}
                                    {e.user_id === userId && ' (you)'}
                                    {userTags[e.user_id] && (
                                        <div>
                                            {userTags[e.user_id].map((tag) => (
                                                <div key={tag} className="sage-caption">
                                                    {tag}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </td>
                                <td>{e.score < 0 ? '—' : e.score}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </div>
    );
}
