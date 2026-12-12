'use client';

import { useState } from 'react';
import { Puzzle } from '@/lib/api';
import { parseQuestion } from './parseQuestion';

interface WheelData {
    letters: (string | null)[];
}
interface WordWheelData {
    prompt: string;
    wheels: WheelData[];
}
interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    loading: boolean;
}

function toRad(deg: number) {
    return (deg * Math.PI) / 180;
}

function WheelSvg({ letters, size = 170 }: { letters: (string | null)[]; size?: number }) {
    const [start, setStart] = useState<number | null>(null);
    const [direction, setDirection] = useState<1 | -1>(1);
    const readOrder =
        start === null
            ? []
            : letters.map(
                  (_, offset) =>
                      letters[(start + offset * direction + letters.length) % letters.length] ?? '?'
              );
    const cx = size / 2;
    const cy = size / 2;
    const R = size * 0.46;
    const r = size * 0.19;
    const labelR = (R + r) / 2;
    const n = letters.length;
    const gap = 2.5; // degrees trimmed from each edge of a segment

    // Node and browsers can round trigonometric results differently before hydration.
    function point(radius: number, angle: number) {
        return [
            (cx + radius * Math.cos(angle)).toFixed(4),
            (cy + radius * Math.sin(angle)).toFixed(4),
        ];
    }

    return (
        <div className="sage-play-stack">
            <svg width={size} height={size} style={{ display: 'block', margin: '0 auto' }}>
                {letters.map((letter, i) => {
                    const startRad = toRad((i * 360) / n - 90 + gap);
                    const endRad = toRad(((i + 1) * 360) / n - 90 - gap);
                    const midRad = (startRad + endRad) / 2;

                    const d = [
                        `M ${point(R, startRad).join(' ')}`,
                        `A ${R} ${R} 0 0 1 ${point(R, endRad).join(' ')}`,
                        `L ${point(r, endRad).join(' ')}`,
                        `A ${r} ${r} 0 0 0 ${point(r, startRad).join(' ')}`,
                        'Z',
                    ].join(' ');

                    const [lx, ly] = point(labelR, midRad);
                    const missing = letter === null;

                    return (
                        <g
                            key={i}
                            role="button"
                            tabIndex={0}
                            aria-pressed={start === i}
                            aria-label={`Start at ${letter ?? 'blank'}, position ${i + 1}`}
                            onClick={() => setStart(i)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    setStart(i);
                                }
                            }}
                        >
                            <path
                                d={d}
                                fill={start === i ? 'var(--sage-tint)' : 'transparent'}
                                stroke={
                                    start === i
                                        ? 'var(--teal)'
                                        : missing
                                          ? 'var(--orange)'
                                          : 'var(--border)'
                                }
                                strokeWidth={missing ? 2 : 1.5}
                                strokeDasharray={missing ? '4 3' : undefined}
                            />
                            <text
                                x={lx}
                                y={ly}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill={missing ? 'var(--orange)' : 'var(--teal)'}
                                fontSize={size * 0.115}
                                fontFamily="inherit"
                                fontWeight="bold"
                            >
                                {missing ? '?' : letter}
                            </text>
                        </g>
                    );
                })}
                <circle
                    cx={cx}
                    cy={cy}
                    r={r * 0.6}
                    fill="transparent"
                    stroke="var(--border)"
                    strokeWidth={1.5}
                />
            </svg>
            <button
                type="button"
                className="sage-secondary"
                aria-label={direction === 1 ? 'Read anticlockwise' : 'Read clockwise'}
                onClick={() => setDirection(direction === 1 ? -1 : 1)}
            >
                {direction === 1 ? '↻ Clockwise' : '↺ Anticlockwise'}
            </button>
            <p className="sage-caption sage-wheel-order" aria-live="polite">
                {start === null ? 'Tap a starting letter' : readOrder.join(' ')}
            </p>
        </div>
    );
}

export default function WordWheelPuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const data = parseQuestion<WordWheelData>(puzzle.question);
    const [words, setWords] = useState<string[]>(() => (data?.wheels ?? []).map(() => ''));

    if (!data)
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );

    function handleSubmit() {
        onSubmit(words.map((w) => w.trim()).join(' '));
    }

    function handleKey(e: React.KeyboardEvent, i: number) {
        if (e.key === 'Enter' && i === data!.wheels.length - 1 && words.every((w) => w.trim())) {
            handleSubmit();
        }
    }

    const canSubmit = words.every((w) => w.trim().length > 0);

    return (
        <>
            <div className="puzzle-prompt" data-testid="puzzle-question">
                {data.prompt}
            </div>

            <div
                style={{
                    display: 'flex',
                    gap: 24,
                    justifyContent: 'center',
                    flexWrap: 'wrap',
                    marginBottom: 20,
                }}
            >
                {data.wheels.map((wheel, wi) => (
                    <div key={wi} className="sage-panel sage-play-stack sage-wheel-card">
                        <WheelSvg letters={wheel.letters} />
                        <input
                            type="text"
                            value={words[wi]}
                            onChange={(e) => {
                                const next = [...words];
                                next[wi] = e.target.value.toUpperCase();
                                setWords(next);
                            }}
                            onKeyDown={(e) => handleKey(e, wi)}
                            disabled={solved}
                            placeholder={`${wheel.letters.length}-letter word`}
                            aria-label={`Wheel ${wi + 1} answer`}
                            maxLength={20}
                            style={{ marginTop: 12, width: 170, textAlign: 'center' }}
                            data-testid={`word-input-${wi}`}
                        />
                    </div>
                ))}
            </div>

            {!solved && (
                <button
                    className="sage-primary sage-full"
                    onClick={handleSubmit}
                    disabled={loading || !canSubmit}
                    data-testid="submit-btn"
                >
                    {loading ? 'Checking...' : 'Submit Words'}
                </button>
            )}
        </>
    );
}
