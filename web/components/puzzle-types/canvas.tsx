import React from 'react';

export const CANVAS_WIDTH = 800;
export const CANVAS_HEIGHT = 600;

/** The app's theme colours (see :root in app/globals.css), as the hex values canvas scenes store. */
export const CANVAS_PALETTE = [
    { name: 'Teal', value: '#4ecca3' },
    { name: 'Orange', value: '#ff9f43' },
    { name: 'Red', value: '#ff6b6b' },
    { name: 'Light', value: '#e0e0e0' },
    { name: 'Grey', value: '#808080' },
    { name: 'Dark grey', value: '#606060' },
    { name: 'Border', value: '#3a3a3a' },
    { name: 'Background', value: '#15191e' },
] as const;

export const CANVAS_BACKGROUND = '#15191e';
export const CANVAS_INK = '#e0e0e0';

interface Style {
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
}

export type Shape = Style &
    (
        | { type: 'rect'; x: number; y: number; w: number; h: number }
        | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
        | { type: 'line'; x1: number; y1: number; x2: number; y2: number; arrow?: boolean }
        | { type: 'path'; points: [number, number][] }
        | { type: 'text'; x: number; y: number; text: string; size: number }
    );

export interface CanvasData {
    prompt: string;
    background?: string;
    alt?: string;
    shapes: Shape[];
}

/** Triangle at the (x2, y2) end of a line. */
export function arrowHead(
    { x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number },
    strokeWidth = 1
) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const size = 10 + strokeWidth * 3;
    const corner = (da: number) =>
        `${x2 - size * Math.cos(angle + da)},${y2 - size * Math.sin(angle + da)}`;
    return `${x2},${y2} ${corner(Math.PI / 7)} ${corner(-Math.PI / 7)}`;
}

export function ShapeView({ shape, ...rest }: { shape: Shape } & React.SVGProps<SVGElement>) {
    const style = {
        fill: shape.fill ?? 'none',
        stroke: shape.stroke ?? 'none',
        strokeWidth: shape.strokeWidth ?? 1,
        strokeLinecap: 'round' as const,
        strokeLinejoin: 'round' as const,
    };
    // Only pointer handlers are ever passed through (by the editor).
    const props = rest as Record<string, unknown>;
    switch (shape.type) {
        case 'rect':
            return (
                <rect
                    x={shape.x}
                    y={shape.y}
                    width={shape.w}
                    height={shape.h}
                    {...style}
                    {...props}
                />
            );
        case 'ellipse':
            return (
                <ellipse
                    cx={shape.cx}
                    cy={shape.cy}
                    rx={shape.rx}
                    ry={shape.ry}
                    {...style}
                    {...props}
                />
            );
        case 'line':
            return (
                <g {...props}>
                    <line
                        x1={shape.x1}
                        y1={shape.y1}
                        x2={shape.x2}
                        y2={shape.y2}
                        {...style}
                        fill="none"
                    />
                    {shape.arrow && (
                        <polygon
                            points={arrowHead(shape, shape.strokeWidth)}
                            fill={shape.stroke ?? 'none'}
                            stroke={shape.stroke ?? 'none'}
                            strokeWidth={1}
                            strokeLinejoin="round"
                        />
                    )}
                </g>
            );
        case 'path':
            return (
                <polyline
                    points={shape.points.map((p) => p.join(',')).join(' ')}
                    {...style}
                    fill="none"
                    {...props}
                />
            );
        case 'text':
            return (
                <text
                    x={shape.x}
                    y={shape.y}
                    fontSize={shape.size}
                    fontFamily="sans-serif"
                    fill={shape.fill ?? CANVAS_INK}
                    {...props}
                >
                    {shape.text}
                </text>
            );
        default:
            return null;
    }
}

export const CanvasScene = React.forwardRef<
    SVGSVGElement,
    {
        shapes: Shape[];
        background?: string;
        alt?: string;
        children?: React.ReactNode;
    } & Omit<React.SVGProps<SVGSVGElement>, 'children' | 'ref'>
>(function CanvasScene(
    { shapes, background = CANVAS_BACKGROUND, alt, children, style, ...rest },
    ref
) {
    return (
        <svg
            ref={ref}
            viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
            role="img"
            aria-label={alt ?? 'puzzle drawing'}
            style={{
                width: '100%',
                display: 'block',
                aspectRatio: `${CANVAS_WIDTH} / ${CANVAS_HEIGHT}`,
                border: '2px solid var(--border)',
                borderRadius: 8,
                background,
                ...style,
            }}
            {...rest}
        >
            {shapes.map((shape, i) => (
                <ShapeView key={i} shape={shape} />
            ))}
            {children}
        </svg>
    );
});
