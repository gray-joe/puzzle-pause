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
interface ScrabbleData {
    prompt: string;
    board: (string | null)[];
    modifiers?: (string | null)[];
    rack: string[];
}

const MODIFIER_STYLES: Record<string, { border: string; background: string; label: string }> = {
    dl: { border: 'var(--scrabble-dl, #87CEEB)', background: 'rgba(135,206,235,0.12)', label: 'DL' },
    tl: { border: 'var(--scrabble-tl, #4169E1)', background: 'rgba(65,105,225,0.12)', label: 'TL' },
    dw: { border: 'var(--scrabble-dw, #FF8C69)', background: 'rgba(255,140,105,0.12)', label: 'DW' },
    tw: { border: 'var(--scrabble-tw, #E63946)', background: 'rgba(230,57,70,0.12)', label: 'TW' },
};

const DEFAULT_TILE = { border: 'var(--teal)', background: 'rgba(78,204,163,0.08)' };

export default function ScrabblePuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const data = parseQuestion<ScrabbleData>(puzzle.question);
    const [word, setWord] = useState('');
    const [score, setScore] = useState('');
    const [previewStart, setPreviewStart] = useState<number | null>(null);
    const preview = word.trim().toUpperCase();

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (loading || !word.trim() || !score.trim()) return;
        onSubmit(word.trim() + ' ' + score.trim());
    }

    const tileStyle = (mod: string | null | undefined): React.CSSProperties => {
        const m = mod && MODIFIER_STYLES[mod];
        return {
            display: 'inline-flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            border: `2px solid ${m ? m.border : DEFAULT_TILE.border}`,
            borderRadius: 4,
            padding: '6px 10px',
            margin: 2,
            minWidth: 36,
            minHeight: 44,
            fontSize: '1.2em',
            background: m ? m.background : DEFAULT_TILE.background,
            position: 'relative',
        };
    };

    if (!data)
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );

    return (
        <>
            <div className="puzzle-prompt" data-testid="puzzle-question">
                {data.prompt}
            </div>

            <section className="sage-panel sage-scrabble-board" aria-label="Board and rack">
                <h2>Board</h2>
                <div style={{ margin: '16px 0 8px', display: 'flex', flexWrap: 'wrap' }}>
                    {data.board.map((cell, i) => {
                        const mod = data.modifiers?.[i] ?? null;
                        const modInfo = mod ? MODIFIER_STYLES[mod] : null;
                        const letter =
                            previewStart === null ? undefined : preview[i - previewStart];
                        return (
                            <div
                                key={i}
                                style={{
                                    ...tileStyle(mod),
                                    color: letter && cell === null ? 'var(--teal)' : undefined,
                                }}
                            >
                                {cell ?? letter ?? '_'}
                                {modInfo && (
                                    <span
                                        style={{
                                            fontSize: '0.58em',
                                            color: 'var(--text)',
                                            lineHeight: 1,
                                            marginTop: 2,
                                        }}
                                    >
                                        {modInfo.label}
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>

                <h2>Rack</h2>
                <div style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap' }}>
                    {data.rack.map((letter, i) => (
                        <div key={i} style={tileStyle(null)}>
                            {letter}
                        </div>
                    ))}
                </div>

                {/* Legend */}
                {data.modifiers?.some(Boolean) && (
                    <div style={{ marginBottom: 16, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                        {Object.entries(MODIFIER_STYLES).map(([key, val]) =>
                            data.modifiers!.includes(key) ? (
                                <span key={key} className="sage-caption">
                                    {val.label} ={' '}
                                    {key === 'dl'
                                        ? 'Double Letter'
                                        : key === 'tl'
                                          ? 'Triple Letter'
                                          : key === 'dw'
                                            ? 'Double Word'
                                            : 'Triple Word'}
                                </span>
                            ) : null
                        )}
                    </div>
                )}

                {!solved && data.board.length > 0 && (
                    <label className="sage-caption">
                        Word placement preview
                        <select
                            className="sage-select"
                            value={previewStart ?? ''}
                            disabled={loading}
                            onChange={(event) =>
                                setPreviewStart(
                                    event.target.value === '' ? null : Number(event.target.value)
                                )
                            }
                        >
                            <option value="">Off</option>
                            {data.board.map((_, index) => (
                                <option key={index} value={index}>
                                    Start at square {index + 1}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
            </section>
            {!solved && (
                <form className="sage-play-stack" onSubmit={handleSubmit}>
                    <div className="sage-scrabble-fields sage-answer-fields">
                        <label>
                            Word
                            <input
                                value={word}
                                onChange={(event) => setWord(event.target.value)}
                                data-testid="answer-input"
                                autoComplete="off"
                                spellCheck={false}
                                disabled={loading}
                            />
                        </label>
                        <label>
                            Score
                            <input
                                value={score}
                                onChange={(event) => setScore(event.target.value)}
                                data-testid="scrabble-score"
                                inputMode="numeric"
                                disabled={loading}
                            />
                        </label>
                    </div>
                    <button
                        type="submit"
                        className="sage-primary sage-full"
                        data-testid="submit-btn"
                        disabled={loading || !word.trim() || !score.trim()}
                    >
                        {loading ? 'Checking…' : 'Check answer'}
                    </button>
                </form>
            )}
        </>
    );
}
