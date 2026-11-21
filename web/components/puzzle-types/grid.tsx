import React from 'react';

export const gridStyle = (cols: number, cellSize = 44): React.CSSProperties => ({
    display: 'grid',
    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
    width: `min(100%, ${cols * cellSize}px)`,
    border: '2px solid var(--border)',
    margin: '16px 0',
});

export const cellStyle = (black = false, background = 'transparent'): React.CSSProperties => ({
    position: 'relative',
    aspectRatio: '1',
    border: '1px solid var(--border)',
    background: black ? 'var(--border)' : background,
});

export function CellNumber({ number }: { number: string | number | null }) {
    if (!number) return null;
    return (
        <span
            style={{
                position: 'absolute',
                top: 1,
                left: 2,
                fontSize: '0.55em',
                lineHeight: 1,
                pointerEvents: 'none',
            }}
        >
            {number}
        </span>
    );
}

/** For mobile keyboards, which don't report the key in onKeyDown: the newly typed character.
 * Drops the existing value first, as the caret may sit before or after it. */
export const lastChar = (value: string, previous: string, disallowed: RegExp) =>
    value.replace(previous, '').replace(disallowed, '').slice(-1).toUpperCase();

/** Read-only filled grid for the result panel; '#' is a black square. */
export function LetterGrid({
    cols,
    cellSize,
    chars,
    numbers = [],
    cellExtra,
    testId,
}: {
    cols: number;
    cellSize?: number;
    chars: string;
    numbers?: (string | number | null)[];
    cellExtra?: (index: number) => React.CSSProperties;
    testId: string;
}) {
    return (
        <div style={gridStyle(cols, cellSize)} data-testid={testId}>
            {chars.split('').map((ch, i) =>
                ch === '#' ? (
                    <div key={i} style={cellStyle(true)} />
                ) : (
                    <div
                        key={i}
                        style={{
                            ...cellStyle(),
                            ...cellExtra?.(i),
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--teal)',
                        }}
                    >
                        <CellNumber number={numbers[i] ?? null} />
                        {ch}
                    </div>
                )
            )}
        </div>
    );
}
