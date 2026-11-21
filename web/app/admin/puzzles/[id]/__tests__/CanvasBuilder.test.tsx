import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CanvasBuilder from '../CanvasBuilder';

afterEach(cleanup);

// happy-dom reports a zero-size box, which the builder treats as an 800x600 scene 1:1.
function drag(from: [number, number], to: [number, number]) {
    const svg = screen.getByTestId('canvas-editor');
    fireEvent.pointerDown(svg, { clientX: from[0], clientY: from[1], pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: to[0], clientY: to[1], pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: to[0], clientY: to[1], pointerId: 1 });
}

const lastScene = (onChange: ReturnType<typeof vi.fn>) =>
    JSON.parse(onChange.mock.calls.at(-1)![0]);

describe('CanvasBuilder', () => {
    it('draws a rectangle, ignores a tiny drag, and undoes', async () => {
        const onChange = vi.fn();
        render(<CanvasBuilder question="" answer="" onChange={onChange} />);

        drag([10, 10], [11, 11]);
        drag([100, 50], [300, 150]);
        await waitFor(() => expect(lastScene(onChange).shapes).toHaveLength(1));
        expect(lastScene(onChange).shapes[0]).toMatchObject({
            type: 'rect',
            x: 100,
            y: 50,
            w: 200,
            h: 100,
        });

        fireEvent.click(screen.getByTestId('canvas-undo'));
        await waitFor(() => expect(lastScene(onChange).shapes).toHaveLength(0));
    });

    it('moves a selected shape and saves the answer', async () => {
        const onChange = vi.fn();
        const scene = JSON.stringify({
            prompt: 'p',
            shapes: [{ type: 'rect', x: 0, y: 0, w: 50, h: 50, fill: '#fff', stroke: '#000' }],
        });
        render(<CanvasBuilder question={scene} answer="cat" onChange={onChange} />);

        fireEvent.click(screen.getByTestId('canvas-tool-select'));
        const shape = screen.getByTestId('canvas-shape-0');
        fireEvent.pointerDown(shape, { clientX: 10, clientY: 10, pointerId: 1 });
        fireEvent.pointerMove(screen.getByTestId('canvas-editor'), {
            clientX: 40,
            clientY: 30,
            pointerId: 1,
        });
        fireEvent.pointerUp(screen.getByTestId('canvas-editor'), { pointerId: 1 });

        await waitFor(() => expect(lastScene(onChange).shapes[0]).toMatchObject({ x: 30, y: 20 }));
        expect(onChange.mock.calls.at(-1)![1]).toBe('cat');

        fireEvent.click(screen.getByTestId('canvas-delete'));
        await waitFor(() => expect(lastScene(onChange).shapes).toHaveLength(0));
    });

    describe('multi-select', () => {
        const rect = (x: number, y: number) => ({
            type: 'rect',
            x,
            y,
            w: 50,
            h: 50,
            fill: '#fff',
            stroke: '#000',
        });
        const scene = JSON.stringify({
            prompt: 'p',
            shapes: [rect(0, 0), rect(100, 0), rect(200, 0), rect(300, 300)],
        });
        const setup = () => {
            const onChange = vi.fn();
            render(<CanvasBuilder question={scene} answer="a" onChange={onChange} />);
            fireEvent.click(screen.getByTestId('canvas-tool-select'));
            return onChange;
        };

        it('shift-click toggles shapes in and out of the selection', () => {
            setup();
            fireEvent.pointerDown(screen.getByTestId('canvas-shape-0'), { pointerId: 1 });
            fireEvent.pointerDown(screen.getByTestId('canvas-shape-2'), {
                pointerId: 1,
                shiftKey: true,
            });
            expect(screen.getByTestId('canvas-selection-count').textContent).toBe('2 selected');
            fireEvent.pointerDown(screen.getByTestId('canvas-shape-0'), {
                pointerId: 1,
                shiftKey: true,
            });
            expect(screen.getByTestId('canvas-selection-count').textContent).toBe('1 selected');
        });

        it('a drag box selects every shape it touches', () => {
            setup();
            drag([-10, -10], [260, 60]); // touches the first three, not the fourth
            expect(screen.getByTestId('canvas-selection-count').textContent).toBe('3 selected');
            expect(screen.queryByTestId('canvas-selected-3')).toBeNull();
            drag([500, 500], [510, 510]); // an empty box clears the selection
            expect(screen.queryByTestId('canvas-selection-count')).toBeNull();
        });

        it('deletes and duplicates the whole selection', async () => {
            const onChange = setup();
            fireEvent.click(screen.getByTestId('canvas-select-all'));
            fireEvent.click(screen.getByTestId('canvas-duplicate'));
            await waitFor(() => expect(lastScene(onChange).shapes).toHaveLength(8));
            expect(lastScene(onChange).shapes[4]).toMatchObject({ x: 20, y: 20 });
            expect(screen.getByTestId('canvas-selection-count').textContent).toBe('4 selected');

            fireEvent.click(screen.getByTestId('canvas-delete'));
            await waitFor(() => expect(lastScene(onChange).shapes).toHaveLength(4));
            expect(lastScene(onChange).shapes[0]).toMatchObject({ x: 0, y: 0 });
        });

        it('moves every selected shape together', async () => {
            const onChange = setup();
            fireEvent.pointerDown(screen.getByTestId('canvas-shape-0'), { pointerId: 1 });
            fireEvent.pointerDown(screen.getByTestId('canvas-shape-1'), {
                pointerId: 1,
                shiftKey: true,
            });
            const svg = screen.getByTestId('canvas-editor');
            fireEvent.pointerDown(screen.getByTestId('canvas-shape-1'), {
                clientX: 110,
                clientY: 10,
                pointerId: 1,
            });
            fireEvent.pointerMove(svg, { clientX: 130, clientY: 40, pointerId: 1 });
            fireEvent.pointerUp(svg, { pointerId: 1 });
            await waitFor(() =>
                expect(lastScene(onChange).shapes[0]).toMatchObject({ x: 20, y: 30 })
            );
            expect(lastScene(onChange).shapes[1]).toMatchObject({ x: 120, y: 30 });
            expect(lastScene(onChange).shapes[2]).toMatchObject({ x: 200, y: 0 }); // untouched
        });

        it('copies and pastes with the keyboard, and restyles the group', async () => {
            const onChange = setup();
            fireEvent.click(screen.getByTestId('canvas-select-all'));
            const builder = screen.getByTestId('canvas-builder');
            fireEvent.keyDown(builder, { key: 'c', ctrlKey: true });
            fireEvent.keyDown(builder, { key: 'v', ctrlKey: true });
            await waitFor(() => expect(lastScene(onChange).shapes).toHaveLength(8));

            fireEvent.change(screen.getByTestId('canvas-stroke-width'), { target: { value: '9' } });
            await waitFor(() =>
                expect(
                    lastScene(onChange)
                        .shapes.slice(4)
                        .every((s: { strokeWidth: number }) => s.strokeWidth === 9)
                ).toBe(true)
            );
            // The pasted copies are what's selected, so deleting leaves the originals.
            fireEvent.keyDown(builder, { key: 'Delete' });
            await waitFor(() => expect(lastScene(onChange).shapes).toHaveLength(4));
            expect(lastScene(onChange).shapes[0].strokeWidth).toBeUndefined();
        });
    });

    describe('app colour palette', () => {
        it('defaults to the app background and teal strokes', async () => {
            const onChange = vi.fn();
            render(<CanvasBuilder question="" answer="" onChange={onChange} />);

            expect(lastScene(onChange).background).toBe('#15191e');
            drag([100, 50], [300, 150]);
            await waitFor(() => expect(lastScene(onChange).shapes).toHaveLength(1));
            expect(lastScene(onChange).shapes[0]).toMatchObject({
                fill: 'none',
                stroke: '#4ecca3',
            });
        });

        it('swatches set the default for new shapes, restyle the selection and set the background', async () => {
            const onChange = vi.fn();
            render(<CanvasBuilder question="" answer="" onChange={onChange} />);

            fireEvent.click(screen.getByTestId('canvas-swatch-stroke-orange'));
            drag([100, 50], [300, 150]);
            await waitFor(() => expect(lastScene(onChange).shapes[0].stroke).toBe('#ff9f43'));

            // The new shape is selected, so a fill swatch restyles it.
            fireEvent.click(screen.getByTestId('canvas-swatch-fill-red'));
            await waitFor(() => expect(lastScene(onChange).shapes[0].fill).toBe('#ff6b6b'));
            expect(screen.getByTestId('canvas-swatch-fill-red').getAttribute('aria-pressed')).toBe(
                'true'
            );

            fireEvent.click(screen.getByTestId('canvas-swatch-background-border'));
            await waitFor(() => expect(lastScene(onChange).background).toBe('#3a3a3a'));
        });

        it('new text uses the light app text colour', async () => {
            const onChange = vi.fn();
            render(<CanvasBuilder question="" answer="" onChange={onChange} />);

            fireEvent.click(screen.getByTestId('canvas-tool-text'));
            fireEvent.pointerDown(screen.getByTestId('canvas-editor'), {
                clientX: 20,
                clientY: 40,
                pointerId: 1,
            });
            await waitFor(() =>
                expect(lastScene(onChange).shapes[0]).toMatchObject({
                    type: 'text',
                    fill: '#e0e0e0',
                })
            );
            expect(
                screen.getByTestId('canvas-swatch-fill-light').getAttribute('aria-pressed')
            ).toBe('true');
        });
    });
});
