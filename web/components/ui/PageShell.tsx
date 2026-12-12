import Nav from './Nav';
import Link from 'next/link';
import ThemeToggle from './ThemeToggle';

interface Props {
    children: React.ReactNode;
    isAdmin?: boolean;
    isLoggedIn?: boolean;
    showNav?: boolean;
    title?: string;
    sage?: boolean;
    game?: boolean;
    variant?: 'admin' | 'reading';
    back?: { href: string; label: string };
}

export default function PageShell({
    children,
    isAdmin,
    isLoggedIn,
    showNav = true,
    title,
    sage,
    game,
    variant,
    back,
}: Props) {
    if (sage) {
        return (
            <main
                className={`sage-page${game ? ' sage-game' : ''}${variant ? ' sage-page-' + variant : ''}`}
            >
                <header className="sage-top">
                    {back ? (
                        <Link href={back.href} className="sage-back">
                            <span aria-hidden="true">‹</span>
                            {back.label}
                        </Link>
                    ) : (
                        <Link href="/" className="sage-brand">
                            <span className="sage-brandmark" aria-hidden="true" />
                            Puzzle Pause
                        </Link>
                    )}
                    <ThemeToggle />
                </header>
                {showNav && (
                    <Nav className="sage-nav" isAdmin={isAdmin} isLoggedIn={isLoggedIn} linksOnly />
                )}
                {children}
            </main>
        );
    }
    return (
        <>
            {showNav && <Nav isAdmin={isAdmin} isLoggedIn={isLoggedIn} title={title} />}
            {children}
        </>
    );
}
