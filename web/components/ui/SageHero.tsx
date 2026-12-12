import type { ReactNode } from 'react';

export default function SageHero({
    title,
    eyebrow,
    children,
    testId,
    heading: Heading = 'h1',
}: {
    title: string;
    eyebrow?: ReactNode;
    children?: ReactNode;
    testId?: string;
    heading?: 'h1' | 'h2';
}) {
    return (
        <header className="sage-hero">
            {eyebrow && <div className="sage-eyebrow">{eyebrow}</div>}
            <Heading data-testid={testId}>{title}</Heading>
            {children}
        </header>
    );
}
