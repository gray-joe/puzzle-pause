'use client';

import { useEffect, useRef, useState } from 'react';
import {
    CANVAS_BACKGROUND,
    CANVAS_HEIGHT,
    CANVAS_INK,
    CANVAS_PALETTE,
    CANVAS_WIDTH,
    CanvasData,
    CanvasScene,
    Shape,
    ShapeView,
} from '@/components/puzzle-types/canvas';

interface Props {
    question: string;
    answer: string;
    onChange: (question: string, answer: string) => void;
}

type Tool = 'select' | 'rect' | 'ellipse' | 'line' | 'arrow' | 'path' | 'text';
type Point = [number, number];

const TOOLS: [Tool, string][] = [
    ['select', 'Select'],
    ['rect', 'Rectangle'],
    ['ellipse', 'Ellipse'],
    ['line', 'Line'],
    ['arrow', 'Arrow'],
    ['path', 'Freehand'],
    ['text', 'Text'],
];

const MAX_SHAPES = 200;
const round1 = (n: number) => Math.round(n * 10) / 10;

function translate(shape: Shape, dx: number, dy: number): Shape {
    switch (shape.type) {
        case 'rect':
        case 'text':
            return { ...shape, x: shape.x + dx, y: shape.y + dy };
        case 'ellipse':
            return { ...shape, cx: shape.cx + dx, cy: shape.cy + dy };
        case 'line':
            return {
                ...shape,
                x1: shape.x1 + dx,
                y1: shape.y1 + dy,
                x2: shape.x2 + dx,
                y2: shape.y2 + dy,
            };
        case 'path':
            return { ...shape, points: shape.points.map(([x, y]) => [x + dx, y + dy]) };
    }
}

function bounds(shape: Shape): [number, number, number, number] {
    switch (shape.type) {
        case 'rect':
            return [shape.x, shape.y, shape.w, shape.h];
        case 'ellipse':
            return [shape.cx - shape.rx, shape.cy - shape.ry, shape.rx * 2, shape.ry * 2];
        case 'line':
            return [
                Math.min(shape.x1, shape.x2),
                Math.min(shape.y1, shape.y2),
                Math.abs(shape.x2 - shape.x1),
                Math.abs(shape.y2 - shape.y1),
            ];
        case 'path': {
            const xs = shape.points.map((p) => p[0]);
            const ys = shape.points.map((p) => p[1]);
            return [
                Math.min(...xs),
                Math.min(...ys),
                Math.max(...xs) - Math.min(...xs),
                Math.max(...ys) - Math.min(...ys),
            ];
        }
        case 'text':
            // Approximate: text has no measurable box without rendering.
            return [
                shape.x,
                shape.y - shape.size,
                shape.text.length * shape.size * 0.55,
                shape.size * 1.2,
            ];
    }
}

function handles(shape: Shape): { id: string; at: Point }[] {
    switch (shape.type) {
        case 'rect':
            return [{ id: 'se', at: [shape.x + shape.w, shape.y + shape.h] }];
        case 'ellipse':
            return [{ id: 'se', at: [shape.cx + shape.rx, shape.cy + shape.ry] }];
        case 'line':
            return [
                { id: 'p1', at: [shape.x1, shape.y1] },
                { id: 'p2', at: [shape.x2, shape.y2] },
            ];
        default:
            return [];
    }
}

function resize(shape: Shape, handle: string, [px, py]: Point): Shape {
    switch (shape.type) {
        case 'rect':
            return { ...shape, w: Math.max(1, px - shape.x), h: Math.max(1, py - shape.y) };
        case 'ellipse':
            return {
                ...shape,
                rx: Math.max(1, Math.abs(px - shape.cx)),
                ry: Math.max(1, Math.abs(py - shape.cy)),
            };
        case 'line':
            return handle === 'p1' ? { ...shape, x1: px, y1: py } : { ...shape, x2: px, y2: py };
        default:
            return shape;
    }
}

// Drop points closer than 3px to the previous kept one so freehand scenes stay small.
function simplify(points: Point[]): Point[] {
    const kept: Point[] = [points[0]];
    for (const p of points.slice(1, -1)) {
        const last = kept[kept.length - 1];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 3) kept.push(p);
    }
    kept.push(points[points.length - 1]);
    return kept.slice(0, 2000);
}

function parseInitial(question: string, answer: string) {
    try {
        const data = JSON.parse(question) as CanvasData;
        if (!Array.isArray(data.shapes)) throw new Error();
        return {
            prompt: data.prompt ?? '',
            background: data.background ?? CANVAS_BACKGROUND,
            alt: data.alt ?? '',
            shapes: data.shapes,
            answer,
        };
    } catch {
        return {
            prompt: 'What is this?',
            background: CANVAS_BACKGROUND,
            alt: '',
            shapes: [] as Shape[],
            answer,
        };
    }
}

function Swatches({
    field,
    value,
    onPick,
}: {
    field: string;
    value?: string;
    onPick: (color: string) => void;
}) {
    return (
        <span style={{ display: 'inline-flex', gap: 4, verticalAlign: 'middle' }}>
            {CANVAS_PALETTE.map(({ name, value: color }) => (
                <button
                    key={color}
                    type="button"
                    title={name}
                    aria-label={`${field} ${name}`}
                    aria-pressed={value?.toLowerCase() === color}
                    data-testid={`canvas-swatch-${field}-${name.toLowerCase().replace(' ', '-')}`}
                    onClick={() => onPick(color)}
                    style={{
                        width: 22,
                        height: 22,
                        padding: 0,
                        borderRadius: 4,
                        background: color,
                        border:
                            value?.toLowerCase() === color
                                ? '2px solid var(--text)'
                                : '1px solid var(--muted)',
                        cursor: 'pointer',
                    }}
                />
            ))}
        </span>
    );
}

type Drag =
    | { kind: 'draw'; start: Point }
    | { kind: 'move'; indices: number[]; origins: Shape[]; start: Point; recorded: boolean }
    | { kind: 'marquee'; start: Point; additive: boolean; moved: boolean }
    | { kind: 'resize'; index: number; origin: Shape; handle: string; recorded: boolean };

export default function CanvasBuilder({ question, answer, onChange }: Props) {
    const [initial] = useState(() => parseInitial(question, answer));
    const [prompt, setPrompt] = useState(initial.prompt);
    const [background, setBackground] = useState(initial.background);
    const [alt, setAlt] = useState(initial.alt);
    const [text, setText] = useState(initial.answer);
    const [shapes, setShapes] = useState<Shape[]>(initial.shapes);
    const [draft, setDraft] = useState<Shape | null>(null);
    const [selection, setSelection] = useState<number[]>([]);
    const [marquee, setMarquee] = useState<[number, number, number, number] | null>(null);
    const [tool, setTool] = useState<Tool>('rect');
    const [style, setStyle] = useState<{ fill: string; stroke: string; strokeWidth: number }>({
        fill: 'none',
        stroke: CANVAS_PALETTE[0].value,
        strokeWidth: 3,
    });
    const [history, setHistory] = useState<{ past: Shape[][]; future: Shape[][] }>({
        past: [],
        future: [],
    });
    const svgRef = useRef<SVGSVGElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const drag = useRef<Drag | null>(null);
    const shapesRef = useRef(shapes);
    shapesRef.current = shapes;
    const draftRef = useRef<Shape | null>(null);
    const marqueeRef = useRef<[number, number, number, number] | null>(null);

    useEffect(() => {
        onChange(JSON.stringify({ prompt, background, ...(alt ? { alt } : {}), shapes }), text);
    }, [prompt, background, alt, shapes, text, onChange]);

    const clipboard = useRef<{ shapes: Shape[]; pastes: number }>({ shapes: [], pastes: 0 });
    const selectionRef = useRef(selection);
    selectionRef.current = selection;

    // `current` is set only for a single selection, which is what has handles and text controls.
    const selected = selection.length === 1 ? selection[0] : null;
    const current = selected !== null ? shapes[selected] : null;
    const selectedShapes = selection.map((i) => shapes[i]).filter(Boolean);
    const styleSource = selectedShapes.find((sh) => sh.type !== 'text') ?? current ?? style;

    function record() {
        setHistory((h) => ({ past: [...h.past, shapesRef.current], future: [] }));
    }

    function commit(next: Shape[]) {
        record();
        setShapes(next);
    }

    function undo() {
        setHistory((h) => {
            if (!h.past.length) return h;
            setShapes(h.past[h.past.length - 1]);
            setSelection([]);
            return { past: h.past.slice(0, -1), future: [shapesRef.current, ...h.future] };
        });
    }

    function redo() {
        setHistory((h) => {
            if (!h.future.length) return h;
            setShapes(h.future[0]);
            setSelection([]);
            return { past: [...h.past, shapesRef.current], future: h.future.slice(1) };
        });
    }

    function scenePoint(e: React.PointerEvent): Point {
        const box = svgRef.current!.getBoundingClientRect();
        // Rounded here so every stored coordinate stays short.
        return [
            round1(((e.clientX - box.left) * CANVAS_WIDTH) / (box.width || CANVAS_WIDTH)),
            round1(((e.clientY - box.top) * CANVAS_HEIGHT) / (box.height || CANVAS_HEIGHT)),
        ];
    }

    function capture(e: React.PointerEvent) {
        svgRef.current?.setPointerCapture?.(e.pointerId);
    }

    // Appends shapes (dropping any beyond the cap) and selects them.
    function addShapes(added: Shape[]) {
        const room = MAX_SHAPES - shapesRef.current.length;
        const kept = added.slice(0, Math.max(room, 0));
        if (!kept.length) return;
        const start = shapesRef.current.length;
        commit([...shapesRef.current, ...kept]);
        setSelection(kept.map((_, i) => start + i));
    }

    const addShape = (shape: Shape) => addShapes([shape]);

    function handleSvgDown(e: React.PointerEvent) {
        const [x, y] = scenePoint(e);
        if (tool === 'select') {
            capture(e);
            drag.current = {
                kind: 'marquee',
                start: [x, y],
                additive: e.shiftKey || e.ctrlKey || e.metaKey,
                moved: false,
            };
            return;
        }
        if (tool === 'text') {
            addShape({
                type: 'text',
                x,
                y,
                text: 'Text',
                size: 32,
                fill: CANVAS_INK,
            });
            setTool('select');
            return;
        }
        capture(e);
        drag.current = { kind: 'draw', start: [x, y] };
        const base = { fill: style.fill, stroke: style.stroke, strokeWidth: style.strokeWidth };
        const first: Shape =
            tool === 'rect'
                ? { type: 'rect', x, y, w: 0, h: 0, ...base }
                : tool === 'ellipse'
                  ? { type: 'ellipse', cx: x, cy: y, rx: 0, ry: 0, ...base }
                  : tool === 'path'
                    ? { type: 'path', points: [[x, y]], ...base, fill: 'none' }
                    : {
                          type: 'line',
                          x1: x,
                          y1: y,
                          x2: x,
                          y2: y,
                          arrow: tool === 'arrow',
                          ...base,
                          fill: 'none',
                      };
        draftRef.current = first;
        setDraft(first);
    }

    function handleMove(e: React.PointerEvent) {
        const d = drag.current;
        if (!d) return;
        const [x, y] = scenePoint(e);
        if (d.kind === 'marquee') {
            if (Math.hypot(x - d.start[0], y - d.start[1]) > 3) d.moved = true;
            if (d.moved) {
                marqueeRef.current = [d.start[0], d.start[1], x, y];
                setMarquee(marqueeRef.current);
            }
            return;
        }
        if (d.kind === 'draw') {
            const shape = draftRef.current!;
            const [sx, sy] = d.start;
            let next: Shape = shape;
            if (shape.type === 'rect')
                next = {
                    ...shape,
                    x: Math.min(sx, x),
                    y: Math.min(sy, y),
                    w: Math.abs(x - sx),
                    h: Math.abs(y - sy),
                };
            else if (shape.type === 'ellipse')
                next = {
                    ...shape,
                    cx: (sx + x) / 2,
                    cy: (sy + y) / 2,
                    rx: Math.abs(x - sx) / 2,
                    ry: Math.abs(y - sy) / 2,
                };
            else if (shape.type === 'line') next = { ...shape, x2: x, y2: y };
            else if (shape.type === 'path') next = { ...shape, points: [...shape.points, [x, y]] };
            draftRef.current = next;
            setDraft(next);
            return;
        }
        if (!d.recorded) {
            record();
            d.recorded = true;
        }
        if (d.kind === 'move') {
            const moved = d.origins.map((o) => translate(o, x - d.start[0], y - d.start[1]));
            setShapes((cur) =>
                cur.map((s, i) => {
                    const k = d.indices.indexOf(i);
                    return k >= 0 ? moved[k] : s;
                })
            );
        } else {
            const next = resize(d.origin, d.handle, [x, y]);
            setShapes((cur) => cur.map((s, i) => (i === d.index ? next : s)));
        }
    }

    function handleUp() {
        const d = drag.current;
        drag.current = null;
        if (d?.kind === 'marquee') {
            const box = marqueeRef.current;
            marqueeRef.current = null;
            setMarquee(null);
            if (!d.moved || !box) {
                if (!d.additive) setSelection([]);
                return;
            }
            const [x1, y1, x2, y2] = [
                Math.min(box[0], box[2]),
                Math.min(box[1], box[3]),
                Math.max(box[0], box[2]),
                Math.max(box[1], box[3]),
            ];
            const hits = shapesRef.current.flatMap((sh, i) => {
                const [bx, by, bw, bh] = bounds(sh);
                return bx <= x2 && bx + bw >= x1 && by <= y2 && by + bh >= y1 ? [i] : [];
            });
            setSelection(
                d.additive
                    ? [...new Set([...selectionRef.current, ...hits])].sort((a, b) => a - b)
                    : hits
            );
            return;
        }
        if (d?.kind !== 'draw') return;
        const shape = draftRef.current;
        draftRef.current = null;
        setDraft(null);
        if (!shape) return;
        const [, , w, h] = bounds(shape);
        if (shape.type === 'path') {
            if (shape.points.length < 2) return;
            addShape({ ...shape, points: simplify(shape.points) });
        } else if (w >= 3 || h >= 3) {
            addShape(shape);
        }
    }

    function startMove(e: React.PointerEvent, index: number) {
        if (tool !== 'select') return;
        e.stopPropagation();
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
            // Toggle this shape in or out of the selection without starting a drag.
            setSelection((cur) =>
                cur.includes(index)
                    ? cur.filter((i) => i !== index)
                    : [...cur, index].sort((a, b) => a - b)
            );
            return;
        }
        capture(e);
        // Dragging a selected shape moves the whole selection; otherwise it selects just this one.
        const indices = selectionRef.current.includes(index) ? selectionRef.current : [index];
        setSelection(indices);
        drag.current = {
            kind: 'move',
            indices,
            origins: indices.map((i) => shapesRef.current[i]),
            start: scenePoint(e),
            recorded: false,
        };
    }

    function startResize(e: React.PointerEvent, index: number, handle: string) {
        e.stopPropagation();
        capture(e);
        drag.current = {
            kind: 'resize',
            index,
            origin: shapesRef.current[index],
            handle,
            recorded: false,
        };
    }

    function update(patch: Partial<Shape> | Record<string, unknown>) {
        if (!selection.length) {
            setStyle((st) => ({ ...st, ...patch }));
            return;
        }
        commit(
            shapes.map((sh, i) => {
                if (!selection.includes(i)) return sh;
                // Lines and paths are never filled, so leave their fill alone.
                const own =
                    sh.type === 'line' || sh.type === 'path' ? { ...patch, fill: sh.fill } : patch;
                return { ...sh, ...own } as Shape;
            })
        );
    }

    function remove() {
        if (!selection.length) return;
        commit(shapes.filter((_, i) => !selection.includes(i)));
        setSelection([]);
        // The Delete button unmounts with the selection; keep keyboard shortcuts working.
        containerRef.current?.focus();
    }

    function duplicate() {
        addShapes(selection.map((i) => translate(shapes[i], 20, 20)));
    }

    function copy() {
        if (selection.length) clipboard.current = { shapes: selectedShapes, pastes: 0 };
    }

    function paste() {
        const { shapes: copied, pastes } = clipboard.current;
        if (!copied.length) return;
        clipboard.current.pastes = pastes + 1;
        addShapes(copied.map((sh) => translate(sh, 20 * (pastes + 1), 20 * (pastes + 1))));
    }

    // Moves the selection to the front or back, keeping its internal order.
    function reorder(toFront: boolean) {
        if (!selection.length) return;
        const rest = shapes.filter((_, i) => !selection.includes(i));
        commit(toFront ? [...rest, ...selectedShapes] : [...selectedShapes, ...rest]);
        setSelection(selection.map((_, k) => (toFront ? shapes.length - selection.length + k : k)));
    }

    function handleKeyDown(e: React.KeyboardEvent) {
        if ((e.target as HTMLElement).closest('input, select, textarea')) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            e.preventDefault();
            if (e.shiftKey) redo();
            else undo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
            e.preventDefault();
            redo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
            e.preventDefault();
            setSelection(shapes.map((_, k) => k));
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
            e.preventDefault();
            copy();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
            e.preventDefault();
            paste();
        } else if (e.key === 'Escape') {
            setSelection([]);
        } else if (selection.length && (e.key === 'Delete' || e.key === 'Backspace')) {
            e.preventDefault();
            remove();
        } else if (selection.length && e.key.startsWith('Arrow')) {
            e.preventDefault();
            const step = e.shiftKey ? 10 : 1;
            const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
            const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
            commit(shapes.map((sh, i) => (selection.includes(i) ? translate(sh, dx, dy) : sh)));
        }
    }

    const filled = styleSource.fill && styleSource.fill !== 'none';

    return (
        <div
            ref={containerRef}
            data-testid="canvas-builder"
            tabIndex={0}
            onKeyDown={handleKeyDown}
            style={{ display: 'flex', flexDirection: 'column', gap: 10, outline: 'none' }}
        >
            <label>
                Prompt
                <input
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    data-testid="canvas-prompt"
                    style={{ width: '100%' }}
                />
            </label>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="toolbar">
                {TOOLS.map(([id, label]) => (
                    <button
                        key={id}
                        type="button"
                        onClick={() => setTool(id)}
                        aria-pressed={tool === id}
                        data-testid={`canvas-tool-${id}`}
                        style={{ fontWeight: tool === id ? 'bold' : undefined }}
                    >
                        {label}
                    </button>
                ))}
                <span style={{ flex: 1 }} />
                <button
                    type="button"
                    onClick={() => setSelection(shapes.map((_, k) => k))}
                    disabled={!shapes.length}
                    data-testid="canvas-select-all"
                >
                    Select all
                </button>
                <button
                    type="button"
                    onClick={undo}
                    disabled={!history.past.length}
                    data-testid="canvas-undo"
                >
                    Undo
                </button>
                <button
                    type="button"
                    onClick={redo}
                    disabled={!history.future.length}
                    data-testid="canvas-redo"
                >
                    Redo
                </button>
            </div>

            <CanvasScene
                ref={svgRef}
                shapes={[]}
                background={background}
                alt="Canvas editor"
                data-testid="canvas-editor"
                onPointerDown={handleSvgDown}
                onPointerMove={handleMove}
                onPointerUp={handleUp}
                onPointerCancel={handleUp}
                style={{ touchAction: 'none', cursor: tool === 'select' ? 'default' : 'crosshair' }}
            >
                {shapes.map((shape, i) => (
                    <ShapeView
                        key={i}
                        shape={shape}
                        data-testid={`canvas-shape-${i}`}
                        onPointerDown={(e: React.PointerEvent) => startMove(e, i)}
                        style={{
                            pointerEvents: 'all',
                            cursor: tool === 'select' ? 'move' : undefined,
                        }}
                    />
                ))}
                {draft && <ShapeView shape={draft} />}
                {selection.map((i) => {
                    const sh = shapes[i];
                    if (!sh) return null;
                    const [bx, by, bw, bh] = bounds(sh);
                    return (
                        <rect
                            key={`sel-${i}`}
                            x={bx - 4}
                            y={by - 4}
                            width={bw + 8}
                            height={bh + 8}
                            fill="none"
                            stroke="#2a9d8f"
                            strokeDasharray="6 4"
                            strokeWidth={2}
                            pointerEvents="none"
                            data-testid={`canvas-selected-${i}`}
                        />
                    );
                })}
                {current &&
                    handles(current).map((h) => (
                        <circle
                            key={h.id}
                            cx={h.at[0]}
                            cy={h.at[1]}
                            r={8}
                            fill="#2a9d8f"
                            data-testid={`canvas-handle-${h.id}`}
                            style={{ cursor: 'nwse-resize' }}
                            onPointerDown={(e) => startResize(e, selected!, h.id)}
                        />
                    ))}
                {marquee && (
                    <rect
                        x={Math.min(marquee[0], marquee[2])}
                        y={Math.min(marquee[1], marquee[3])}
                        width={Math.abs(marquee[2] - marquee[0])}
                        height={Math.abs(marquee[3] - marquee[1])}
                        fill="rgba(42,157,143,0.15)"
                        stroke="#2a9d8f"
                        strokeWidth={1}
                        pointerEvents="none"
                        data-testid="canvas-marquee"
                    />
                )}
            </CanvasScene>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                {(!selection.length || !selectedShapes.every((sh) => sh.type === 'text')) && (
                    <>
                        <div data-testid="canvas-fill-row">
                            Fill{' '}
                            <Swatches
                                field="fill"
                                value={styleSource.fill}
                                onPick={(c) => update({ fill: c })}
                            />{' '}
                            <input
                                type="color"
                                aria-label="Custom fill colour"
                                value={filled ? styleSource.fill : CANVAS_BACKGROUND}
                                onChange={(e) => update({ fill: e.target.value })}
                                data-testid="canvas-fill"
                            />{' '}
                            <label>
                                <input
                                    type="checkbox"
                                    checked={!filled}
                                    onChange={(e) =>
                                        update({
                                            fill: e.target.checked
                                                ? 'none'
                                                : CANVAS_PALETTE[0].value,
                                        })
                                    }
                                    data-testid="canvas-no-fill"
                                />{' '}
                                no fill
                            </label>
                        </div>
                        <div data-testid="canvas-stroke-row">
                            Stroke{' '}
                            <Swatches
                                field="stroke"
                                value={styleSource.stroke}
                                onPick={(c) => update({ stroke: c })}
                            />{' '}
                            <input
                                type="color"
                                aria-label="Custom stroke colour"
                                value={
                                    styleSource.stroke && styleSource.stroke !== 'none'
                                        ? styleSource.stroke
                                        : CANVAS_INK
                                }
                                onChange={(e) => update({ stroke: e.target.value })}
                                data-testid="canvas-stroke"
                            />
                        </div>
                        <label>
                            Width{' '}
                            <input
                                type="number"
                                min={0}
                                max={50}
                                value={styleSource.strokeWidth ?? 1}
                                onChange={(e) =>
                                    update({
                                        strokeWidth: Math.min(
                                            50,
                                            Math.max(0, Number(e.target.value))
                                        ),
                                    })
                                }
                                data-testid="canvas-stroke-width"
                                style={{ width: 60 }}
                            />
                        </label>
                    </>
                )}
                {current?.type === 'text' && (
                    <>
                        <label>
                            Text{' '}
                            <input
                                value={current.text}
                                maxLength={100}
                                onChange={(e) => e.target.value && update({ text: e.target.value })}
                                data-testid="canvas-text"
                            />
                        </label>
                        <label>
                            Size{' '}
                            <input
                                type="number"
                                min={8}
                                max={200}
                                value={current.size}
                                onChange={(e) =>
                                    update({
                                        size: Math.min(200, Math.max(8, Number(e.target.value))),
                                    })
                                }
                                data-testid="canvas-text-size"
                                style={{ width: 60 }}
                            />
                        </label>
                        <div data-testid="canvas-fill-row">
                            Colour{' '}
                            <Swatches
                                field="fill"
                                value={current.fill ?? CANVAS_INK}
                                onPick={(c) => update({ fill: c })}
                            />{' '}
                            <input
                                type="color"
                                aria-label="Custom text colour"
                                value={current.fill ?? CANVAS_INK}
                                onChange={(e) => update({ fill: e.target.value })}
                                data-testid="canvas-fill"
                            />
                        </div>
                    </>
                )}
                {selection.length > 0 && (
                    <>
                        <span data-testid="canvas-selection-count">
                            {selection.length} selected
                        </span>
                        <button
                            type="button"
                            onClick={() => reorder(true)}
                            data-testid="canvas-front"
                        >
                            Bring to front
                        </button>
                        <button
                            type="button"
                            onClick={() => reorder(false)}
                            data-testid="canvas-back"
                        >
                            Send to back
                        </button>
                        <button type="button" onClick={duplicate} data-testid="canvas-duplicate">
                            Duplicate
                        </button>
                        <button type="button" onClick={remove} data-testid="canvas-delete">
                            Delete
                        </button>
                    </>
                )}
            </div>

            <div data-testid="canvas-background-row">
                Background <Swatches field="background" value={background} onPick={setBackground} />{' '}
                <input
                    type="color"
                    aria-label="Custom background colour"
                    value={background}
                    onChange={(e) => setBackground(e.target.value)}
                    data-testid="canvas-background"
                />
            </div>
            <label>
                Description for screen readers (optional)
                <input
                    value={alt}
                    onChange={(e) => setAlt(e.target.value)}
                    data-testid="canvas-alt"
                    style={{ width: '100%' }}
                />
            </label>
            <label>
                Answer (use | to separate alternatives, e.g. house|a house)
                <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    data-testid="canvas-answer"
                    style={{ width: '100%' }}
                />
            </label>
            <div className="muted" style={{ fontSize: '0.9em' }} data-testid="canvas-status">
                {shapes.length} / {MAX_SHAPES} shapes.{' '}
                {tool === 'select'
                    ? 'Click a shape to select it (Shift-click adds more, or drag a box around several); drag to move, drag the dots to resize. Ctrl/Cmd+A selects all, Ctrl/Cmd+C and V copy and paste, Delete removes.'
                    : 'Drag on the canvas to draw; click to place text.'}
            </div>
        </div>
    );
}
