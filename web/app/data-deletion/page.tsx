import type { Metadata } from 'next';
import Link from 'next/link';
import PageShell from '@/components/ui/PageShell';
import SageHero from '@/components/ui/SageHero';

const supportEmail = 'support@puzzlepause.app';
const deletionSubject = encodeURIComponent('Puzzle Pause data deletion request');
const deletionBody = encodeURIComponent(
    'Please delete my Puzzle Pause account and associated personal data.\n\nAccount email:\n'
);

export const metadata: Metadata = {
    title: 'Data Deletion',
    description: 'Request deletion of your Puzzle Pause account data.',
};

export default function DataDeletionPage() {
    return (
        <PageShell sage variant="reading">
            <SageHero title="Request Data Deletion" />
            <article className="sage-reading">
                <p>
                    You can request deletion of your Puzzle Pause account and associated personal
                    data at any time.
                </p>

                <h2>Self-service deletion</h2>
                <p>
                    You can delete your account directly from the{' '}
                    <Link href="/account">Account page</Link> — no email needed.
                </p>

                <h2>Request deletion via email</h2>
                <p>
                    Email <a href={`mailto:${supportEmail}`}>{supportEmail}</a> from the email
                    address used for your Puzzle Pause account and ask us to delete your data.
                </p>
                <p>
                    If you cannot send from your account email, include the account email address in
                    your request so we can verify ownership before deleting data.
                </p>

                <a
                    className="sage-primary"
                    href={`mailto:${supportEmail}?subject=${deletionSubject}&body=${deletionBody}`}
                >
                    Email deletion request
                </a>

                <h2>What we delete</h2>
                <p>
                    We delete account information, saved gameplay progress, scores, league
                    membership, and active sessions associated with your account.
                </p>

                <h2>What may remain temporarily</h2>
                <p>
                    Limited records may remain temporarily in backups, security logs, or records we
                    must keep for legitimate business or legal reasons.
                </p>

                <p>
                    See the <Link href="/privacy">Privacy Policy</Link> for more information.
                </p>
            </article>
        </PageShell>
    );
}
