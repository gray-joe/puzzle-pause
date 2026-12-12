'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

export function PuzzleArtwork({ label, children }: { label: string; children: ReactNode }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [expanded, setExpanded] = useState(false);

    useEffect(() => {
        if (expanded) dialog.current?.showModal();
    }, [expanded]);

    return (
        <div className="sage-play-stack">
            {children}
            <button type="button" className="sage-secondary" onClick={() => setExpanded(true)}>
                Enlarge {label}
            </button>
            {expanded && (
                <dialog
                    className="sage-art-dialog"
                    ref={dialog}
                    aria-label={label}
                    onClose={() => setExpanded(false)}
                >
                    <form method="dialog">
                        <button className="sage-secondary" type="submit" autoFocus>
                            Close
                        </button>
                    </form>
                    {children}
                </dialog>
            )}
        </div>
    );
}

export function PuzzlePhoto({ src, alt }: { src: string; alt: string }) {
    const [attempt, setAttempt] = useState(0);
    const [failed, setFailed] = useState(false);
    const image = useRef<HTMLImageElement>(null);

    useEffect(() => {
        const current = image.current;
        if (current?.complete && current.naturalWidth === 0) setFailed(true);
    }, [attempt, src]);

    return failed ? (
        <div className="sage-panel sage-play-stack">
            <p role="status">The puzzle image couldn’t load.</p>
            <button
                className="sage-secondary"
                type="button"
                onClick={() => {
                    setAttempt((previous) => previous + 1);
                    setFailed(false);
                }}
            >
                Retry image
            </button>
        </div>
    ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            ref={image}
            className="sage-puzzle-photo"
            key={attempt}
            src={src}
            alt={alt}
            onError={() => setFailed(true)}
        />
    );
}
