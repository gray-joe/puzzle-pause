import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import CanvasPuzzle from '../CanvasPuzzle';
import { arrowHead } from '../canvas';
import { Puzzle } from '@/lib/api';

afterEach(cleanup);

const shapes = [
    { type: 'rect', x: 1, y: 2, w: 30, h: 40, fill: '#ff0000', stroke: '#000000', strokeWidth: 2 },
    { type: 'ellipse', cx: 50, cy: 50, rx: 10, ry: 5 },
    { type: 'line', x1: 0, y1: 0, x2: 100, y2: 0, stroke: '#000000', arrow: true },
    {
        type: 'path',
        points: [
            [0, 0],
            [5, 5],
        ],
        stroke: '#000000',
    },
    { type: 'text', x: 5, y: 5, text: 'hi', size: 20 },
    { type: 'star' }, // unknown shapes are skipped rather than crashing
];

const puzzle: Puzzle = {
    id: 1,
    puzzle_date: '2026-01-01',
    puzzle_type: 'canvas',
    puzzle_name: 'Test',
    question: JSON.stringify({ prompt: 'What?', shapes }),
    hint: null,
    has_hint: false,
    puzzle_number: 1,
};

describe('CanvasPuzzle', () => {
    it('renders each shape as SVG and submits the typed answer', () => {
        const onSubmit = vi.fn();
        render(<CanvasPuzzle puzzle={puzzle} solved={false} onSubmit={onSubmit} loading={false} />);

        const svg = screen.getByTestId('canvas-scene').querySelector('svg')!;
        expect(svg.querySelectorAll('rect, ellipse, line, polyline, text').length).toBe(5);
        expect(svg.querySelector('polygon')).not.toBeNull(); // arrow head
        expect(svg.querySelector('rect')!.getAttribute('fill')).toBe('#ff0000');
        expect(svg.querySelector('text')!.textContent).toBe('hi');

        fireEvent.change(screen.getByTestId('answer-input'), { target: { value: ' cat ' } });
        fireEvent.click(screen.getByTestId('submit-btn'));
        expect(onSubmit).toHaveBeenCalledWith('cat');
    });

    it('shows an error for invalid data', () => {
        render(
            <CanvasPuzzle
                puzzle={{ ...puzzle, question: 'nope' }}
                solved={false}
                onSubmit={vi.fn()}
                loading={false}
            />
        );
        expect(screen.getByText('Invalid puzzle data.')).toBeTruthy();
    });
});

describe('arrowHead', () => {
    it('points at the end of the line', () => {
        expect(arrowHead({ x1: 0, y1: 0, x2: 100, y2: 0 }).startsWith('100,0 ')).toBe(true);
    });
});
