'use client';

import { useRef, useState, type ReactNode } from 'react';
import SageHero from '@/components/ui/SageHero';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

export default function AccountActions({
    displayName,
    email,
    children,
}: {
    displayName: string;
    email: string;
    children: ReactNode;
}) {
    const router = useRouter();
    const [name, setName] = useState(displayName);
    const [editing, setEditing] = useState(false);
    const editButton = useRef<HTMLButtonElement>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(false);
    const [deleteConfirm, setDeleteConfirm] = useState(false);
    const [deleting, setDeleting] = useState(false);

    async function handleSave(e: React.FormEvent) {
        e.preventDefault();
        setLoading(true);
        setError('');
        setSaved(false);
        try {
            await api.account.update(name.trim());
            setSaved(true);
            setEditing(false);
            editButton.current?.focus();
            router.refresh();
        } catch (err: any) {
            setError(err.message ?? 'Failed to save');
        } finally {
            setLoading(false);
        }
    }

    async function handleLogout() {
        await api.auth.logout().catch(() => {});
        router.push('/login');
        router.refresh();
    }

    async function handleDeleteAccount() {
        setDeleting(true);
        setError('');
        try {
            await api.account.delete();
            router.push('/login');
            router.refresh();
        } catch (err: any) {
            setError(err.message ?? 'Failed to delete account');
            setDeleting(false);
            setDeleteConfirm(false);
        }
    }

    const profile = displayName || 'Puzzle player';
    const initials =
        displayName
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part.charAt(0))
            .join('')
            .toUpperCase() || 'PP';

    return (
        <>
            <SageHero title="Account" testId="title">
                <div className="sage-profile">
                    <span className="sage-avatar" aria-hidden="true">
                        {initials}
                    </span>
                    <div className="sage-profile-copy">
                        <h2 data-testid="profile-display-name">{profile}</h2>
                        <p data-testid="account-email">{email}</p>
                    </div>
                    <button
                        type="button"
                        className="sage-secondary"
                        ref={editButton}
                        aria-expanded={editing}
                        aria-controls="edit-display-name"
                        data-testid="edit-name-btn"
                        onClick={() => {
                            setEditing(!editing);
                            setName(displayName);
                            setSaved(false);
                            setError('');
                        }}
                    >
                        Edit
                    </button>
                </div>
            </SageHero>
            <div id="edit-display-name">
                {editing && (
                    <form className="sage-form sage-panel" onSubmit={handleSave}>
                        <label>
                            Display name
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                autoFocus
                                autoComplete="nickname"
                                maxLength={40}
                                data-testid="display-name-input"
                            />
                        </label>
                        <button
                            type="submit"
                            className="sage-primary"
                            disabled={loading}
                            data-testid="save-name-btn"
                        >
                            {loading ? 'Saving…' : 'Save'}
                        </button>
                    </form>
                )}
                {saved && (
                    <p className="sage-board-status" role="status" data-testid="save-success">
                        Display name saved.
                    </p>
                )}
            </div>

            {children}

            <section className="sage-section sage-settings" aria-labelledby="account-settings">
                <h2 id="account-settings">Account settings</h2>
                <button
                    className="sage-settings-row"
                    onClick={handleLogout}
                    data-testid="logout-btn"
                >
                    Sign out <span aria-hidden="true">›</span>
                </button>
                <Link
                    href="/how-to-play"
                    className="sage-settings-row"
                    data-testid="how-to-play-link"
                >
                    How to play <span aria-hidden="true">›</span>
                </Link>
                <Link href="/privacy" className="sage-settings-row" data-testid="privacy-link">
                    Privacy policy <span aria-hidden="true">›</span>
                </Link>
                {deleteConfirm ? (
                    <div className="sage-panel sage-section">
                        <p className="error">
                            Permanently delete your account, scores, progress, and league
                            memberships?
                        </p>
                        <div className="sage-actions">
                            <button
                                type="button"
                                className="sage-quiet"
                                onClick={() => setDeleteConfirm(false)}
                                disabled={deleting}
                                data-testid="cancel-delete-btn"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="sage-secondary sage-danger"
                                onClick={handleDeleteAccount}
                                disabled={deleting}
                                data-testid="confirm-delete-btn"
                            >
                                {deleting ? 'Deleting…' : 'Yes, delete my account'}
                            </button>
                        </div>
                    </div>
                ) : (
                    <button
                        type="button"
                        className="sage-settings-row sage-danger"
                        onClick={() => setDeleteConfirm(true)}
                        data-testid="delete-account-btn"
                    >
                        Delete account
                    </button>
                )}
                {error && !editing && (
                    <p className="error" role="alert" data-testid="save-error">
                        {error}
                    </p>
                )}
            </section>
            {error && editing && (
                <p className="error" role="alert" data-testid="save-error">
                    {error}
                </p>
            )}
        </>
    );
}
