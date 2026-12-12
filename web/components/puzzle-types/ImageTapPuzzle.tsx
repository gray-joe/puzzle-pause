'use client';

import { useState } from 'react';
import { Puzzle } from '@/lib/api';
import { parseQuestion } from './parseQuestion';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    loading: boolean;
}
interface ImageTapData {
    prompt: string;
    image_url: string;
    target?: { x: number; y: number; radius: number };
}

export default function ImageTapPuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const data = parseQuestion<ImageTapData>(puzzle.question);
    const [tapped, setTapped] = useState<{ x: number; y: number } | null>(null);

    function handleTap(e: React.PointerEvent<HTMLDivElement>) {
        if (solved || loading) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const x = clamp((e.clientX - rect.left) / rect.width);
        const y = clamp((e.clientY - rect.top) / rect.height);
        setTapped({ x, y });
    }

    function clamp(value: number) {
        return Math.min(1, Math.max(0, value));
    }

    function adjustPin(dx: number, dy: number) {
        if (solved || loading) return;
        setTapped((pin) => ({ x: clamp((pin?.x ?? 0.5) + dx), y: clamp((pin?.y ?? 0.5) + dy) }));
    }

    function handleSubmit() {
        if (!tapped) return;
        onSubmit(`${tapped.x.toFixed(4)},${tapped.y.toFixed(4)}`);
    }

    if (!data)
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );

    return (
        <>
            <div className="content-meta" data-testid="puzzle-question">
                {data.prompt}
            </div>
            <div
                // Pointer events preserve fractional touch coordinates; compatibility clicks
                // round them to integer pixels and can make an exact target unreachable.
                onPointerUp={handleTap}
                style={{
                    position: 'relative',
                    cursor: solved ? 'default' : 'crosshair',
                    marginBottom: 12,
                }}
            >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src={data.image_url}
                    alt="puzzle image"
                    style={{
                        width: '100%',
                        display: 'block',
                        borderRadius: 8,
                        border: '2px solid var(--border)',
                        aspectRatio: '4 / 3',
                        objectFit: 'contain',
                    }}
                />
                {tapped && !solved && (
                    <div
                        style={{
                            position: 'absolute',
                            left: `${tapped.x * 100}%`,
                            top: `${tapped.y * 100}%`,
                            transform: 'translate(-50%, -50%)',
                            width: 20,
                            height: 20,
                            borderRadius: '50%',
                            border: '3px solid var(--teal)',
                            pointerEvents: 'none',
                        }}
                    />
                )}
                {/* Show target after solving */}
                {solved && data.target && (
                    <div
                        style={{
                            position: 'absolute',
                            left: `${data.target.x * 100}%`,
                            top: `${data.target.y * 100}%`,
                            transform: 'translate(-50%, -50%)',
                            width: `${data.target.radius * 200}%`,
                            aspectRatio: '1',
                            borderRadius: '50%',
                            border: '3px solid var(--teal)',
                            background: 'rgba(78, 204, 163, 0.2)',
                            pointerEvents: 'none',
                        }}
                    />
                )}
            </div>
            {!solved && (
                <div className="sage-play-stack">
                    <p className="sage-caption" role="status">
                        {tapped
                            ? 'Pin placed. Tap again or use the arrows to adjust it.'
                            : 'Tap the image to place your pin.'}
                    </p>
                    <div className="sage-tile-row" role="group" aria-label="Adjust pin">
                        {(
                            [
                                ['Left', '←', -0.005, 0],
                                ['Up', '↑', 0, -0.005],
                                ['Down', '↓', 0, 0.005],
                                ['Right', '→', 0.005, 0],
                            ] as const
                        ).map(([direction, symbol, dx, dy]) => (
                            <button
                                key={direction}
                                className="sage-secondary"
                                type="button"
                                aria-label={`Move pin ${direction.toLowerCase()}`}
                                disabled={loading || !tapped}
                                onClick={() => adjustPin(dx, dy)}
                            >
                                {symbol}
                            </button>
                        ))}
                    </div>
                    {!tapped && (
                        <button
                            className="sage-quiet"
                            type="button"
                            disabled={loading}
                            onClick={() => adjustPin(0, 0)}
                        >
                            Place pin at centre
                        </button>
                    )}
                </div>
            )}
            {!solved && (
                <button
                    className="sage-primary sage-full"
                    onClick={handleSubmit}
                    disabled={loading || !tapped}
                    data-testid="submit-btn"
                >
                    {loading ? 'Checking...' : 'Check location'}
                </button>
            )}
        </>
    );
}
