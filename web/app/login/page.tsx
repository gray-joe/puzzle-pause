'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import PageShell from '@/components/ui/PageShell';
import SageHero from '@/components/ui/SageHero';

export default function LoginPage() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [sent, setSent] = useState(false);
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const emailInput = useRef<HTMLInputElement>(null);
    const codeInput = useRef<HTMLInputElement>(null);
    const editingEmail = useRef(false);

    useEffect(() => {
        if (sent) codeInput.current?.focus();
        else if (editingEmail.current) emailInput.current?.focus();
    }, [sent]);

    async function handleLogin(e: React.FormEvent) {
        e.preventDefault();
        if (loading) return;
        setError('');
        setLoading(true);
        try {
            await api.auth.login(email);
            setSent(true);
        } catch (err: any) {
            setError(err.message ?? 'Failed to send code');
        } finally {
            setLoading(false);
        }
    }

    async function handleVerify(e: React.FormEvent) {
        e.preventDefault();
        if (loading) return;
        setError('');
        setLoading(true);
        try {
            await api.auth.verify(email, code);
            router.push('/puzzle');
            router.refresh();
        } catch (err: any) {
            setError(err.message ?? 'Invalid code');
        } finally {
            setLoading(false);
        }
    }

    return (
        <PageShell sage showNav={false}>
            <SageHero title={sent ? 'Enter your code' : 'Sign in'}>
                {sent ? (
                    <p data-testid="verify-meta">
                        Code sent to <strong>{email}</strong>. Enter the 6-character code from your
                        email.
                    </p>
                ) : (
                    <p data-testid="login-meta">
                        Enter your email to receive a login code. No password required.
                    </p>
                )}
            </SageHero>

            <div className="sage-panel sage-login">
                {sent ? (
                    <form className="sage-form" onSubmit={handleVerify} data-testid="verify-form">
                        <label>
                            6-character code
                            <input
                                ref={codeInput}
                                className="sage-login-code"
                                data-testid="code-input"
                                type="text"
                                value={code}
                                onChange={(event) => setCode(event.target.value.toUpperCase())}
                                placeholder="XXXXXX"
                                autoComplete="one-time-code"
                                autoCapitalize="characters"
                                spellCheck={false}
                                maxLength={6}
                                required
                                readOnly={loading}
                                aria-invalid={!!error}
                                aria-describedby={error ? 'login-error' : undefined}
                            />
                        </label>
                        <button
                            data-testid="verify-btn"
                            type="submit"
                            className="sage-primary"
                            disabled={loading}
                        >
                            {loading ? 'Verifying…' : 'Verify code'}
                        </button>
                    </form>
                ) : (
                    <form className="sage-form" onSubmit={handleLogin} data-testid="login-form">
                        <label>
                            Email address
                            <input
                                ref={emailInput}
                                data-testid="email-input"
                                type="email"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                placeholder="your@email.com"
                                autoComplete="email"
                                required
                                readOnly={loading}
                                aria-invalid={!!error}
                                aria-describedby={error ? 'login-error' : undefined}
                            />
                        </label>
                        <button
                            data-testid="send-code-btn"
                            type="submit"
                            className="sage-primary"
                            disabled={loading}
                        >
                            {loading ? 'Sending…' : 'Send code'}
                        </button>
                    </form>
                )}
                {error && (
                    <p id="login-error" className="error" data-testid="login-error" role="alert">
                        {error}
                    </p>
                )}
                {sent && (
                    <button
                        type="button"
                        data-testid="change-email-btn"
                        className="sage-secondary"
                        disabled={loading}
                        onClick={() => {
                            editingEmail.current = true;
                            setSent(false);
                            setCode('');
                            setError('');
                        }}
                    >
                        Use a different email
                    </button>
                )}
            </div>
        </PageShell>
    );
}
