import type { ReactNode } from 'react';
import PageShell from '@/components/ui/PageShell';
import SageHero from '@/components/ui/SageHero';

export default function AdminShell({
    title,
    back,
    actions,
    children,
}: {
    title: string;
    back?: { href: string; label: string };
    actions?: ReactNode;
    children: ReactNode;
}) {
    return (
        <PageShell sage variant="admin" isAdmin isLoggedIn back={back}>
            <SageHero title={title} testId="title">
                {actions && <div className="sage-actions">{actions}</div>}
            </SageHero>
            {children}
        </PageShell>
    );
}

export function AdminTable({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="admin-wide-table" role="region" aria-label={label} tabIndex={0}>
            <table>{children}</table>
        </div>
    );
}
