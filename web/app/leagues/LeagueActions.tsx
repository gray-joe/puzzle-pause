'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

export default function LeagueActions() {
    const router = useRouter();
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [form, setForm] = useState<'join' | 'create' | null>(null);
    const [loading, setLoading] = useState(false);

    async function handleCreate(e: React.FormEvent) {
        e.preventDefault();
        if (loading || !name.trim()) return;
        setLoading(true);
        setError('');
        try {
            const league = await api.leagues.create(name.trim());
            router.push(`/leagues/${league.id}`);
            router.refresh();
        } catch (err: any) {
            setError(err.message ?? 'Failed to create league');
        } finally {
            setLoading(false);
        }
    }

    async function handleJoin(e: React.FormEvent) {
        e.preventDefault();
        if (loading || !code.trim()) return;
        setLoading(true);
        setError('');
        try {
            const league = await api.leagues.join(code.trim());
            router.push(`/leagues/${league.id}`);
            router.refresh();
        } catch (err: any) {
            setError(err.message ?? 'League not found');
        } finally {
            setLoading(false);
        }
    }

    function toggleForm(next: 'join' | 'create') {
        setError('');
        setForm(form === next ? null : next);
    }

    return (
        <div className="sage-section">
            <div className="sage-flex">
                <button
                    type="button"
                    className="sage-primary"
                    disabled={loading}
                    aria-expanded={form === 'join'}
                    aria-controls="join-league"
                    onClick={() => toggleForm('join')}
                >
                    Join league
                </button>
                <button
                    type="button"
                    className="sage-secondary"
                    disabled={loading}
                    aria-expanded={form === 'create'}
                    aria-controls="create-league"
                    onClick={() => toggleForm('create')}
                >
                    Create league
                </button>
            </div>
            <div id="create-league" hidden={form !== 'create'}>
                {form === 'create' && (
                    <form
                        onSubmit={handleCreate}
                        className="sage-form sage-panel sage-section"
                        data-testid="create-league-form"
                    >
                        <label>
                            League name
                            <input
                                data-testid="league-name-input"
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                autoFocus
                                required
                            />
                        </label>
                        <button type="submit" className="sage-primary" disabled={loading}>
                            {loading ? 'Creating…' : 'Create'}
                        </button>
                    </form>
                )}
            </div>
            <div id="join-league" hidden={form !== 'join'}>
                {form === 'join' && (
                    <form
                        onSubmit={handleJoin}
                        className="sage-form sage-panel sage-section"
                        data-testid="join-league-form"
                    >
                        <label>
                            Six-character invite code
                            <input
                                data-testid="invite-code-input"
                                type="text"
                                value={code}
                                onChange={(e) => setCode(e.target.value.toUpperCase())}
                                maxLength={6}
                                autoComplete="off"
                                autoCapitalize="characters"
                                autoFocus
                                required
                            />
                        </label>
                        <button type="submit" className="sage-primary" disabled={loading}>
                            {loading ? 'Joining…' : 'Join'}
                        </button>
                    </form>
                )}
            </div>
            {error && (
                <p className="error sage-section" role="alert" data-testid="league-error">
                    {error}
                </p>
            )}
        </div>
    );
}
