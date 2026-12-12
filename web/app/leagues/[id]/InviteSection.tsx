'use client';

import { useState } from 'react';

export default function InviteSection({
    inviteCode,
    collapsed,
}: {
    inviteCode: string;
    collapsed?: boolean;
}) {
    const [copied, setCopied] = useState(false);
    const inviteUrl = 'https://puzzlepause.app/leagues/join?code=' + encodeURIComponent(inviteCode);
    const content = (
        <div className="sage-invite">
            <p>
                Invite code: <strong data-testid="league-invite-code">{inviteCode}</strong>
            </p>
            <a href={inviteUrl} className="sage-caption">
                {inviteUrl}
            </a>
            <button
                type="button"
                className="sage-secondary"
                data-testid="copy-link-btn"
                onClick={async () => {
                    try {
                        await navigator.clipboard.writeText(inviteUrl);
                        setCopied(true);
                    } catch {
                        setCopied(false);
                    }
                }}
            >
                {copied ? 'Copied' : 'Copy link'}
            </button>
        </div>
    );

    return collapsed ? (
        <details className="sage-disclosure">
            <summary>Invite code</summary>
            {content}
        </details>
    ) : (
        content
    );
}
