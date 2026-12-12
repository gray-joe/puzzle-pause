'use client';

import { useId, useState } from 'react';
import {
    DndContext,
    closestCenter,
    DragEndEvent,
    KeyboardSensor,
    PointerSensor,
    TouchSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    SortableContext,
    rectSortingStrategy,
    useSortable,
    arrayMove,
    sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Puzzle } from '@/lib/api';
import { parseQuestion } from './parseQuestion';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (g: string) => void;
    loading: boolean;
}
interface ImageOrderData {
    prompt: string;
    images: string[];
}

function SortableImage({
    id,
    src,
    position,
    total,
    disabled,
    onMove,
}: {
    id: string;
    src: string;
    position: number;
    total: number;
    disabled: boolean;
    onMove: (delta: number) => void;
}) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id,
        disabled,
    });
    return (
        <div
            ref={setNodeRef}
            className="sage-image-card"
            style={{
                transform: CSS.Transform.toString(transform),
                transition,
                opacity: isDragging ? 0.7 : 1,
                zIndex: isDragging ? 1 : undefined,
            }}
        >
            <div
                {...attributes}
                {...listeners}
                aria-label={`Reorder image ${position + 1}`}
                className="sage-image-drag"
            >
                <span>Position {position + 1}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`Puzzle image ${Number(id) + 1}`} draggable={false} />
            </div>
            <div className="sage-tile-row">
                <button
                    type="button"
                    className="sage-secondary"
                    disabled={disabled || position === 0}
                    aria-label={`Move image ${position + 1} earlier`}
                    onClick={() => onMove(-1)}
                >
                    ←
                </button>
                <button
                    type="button"
                    className="sage-secondary"
                    disabled={disabled || position === total - 1}
                    aria-label={`Move image ${position + 1} later`}
                    onClick={() => onMove(1)}
                >
                    →
                </button>
            </div>
        </div>
    );
}

export default function ImageOrderPuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const dragContextId = useId();
    const data = parseQuestion<ImageOrderData>(puzzle.question);
    const [order, setOrder] = useState(() => data?.images.map((_, i) => String(i)) ?? []);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 130, tolerance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            setOrder((prev) => {
                const oldIdx = prev.indexOf(String(active.id));
                const newIdx = prev.indexOf(String(over.id));
                return arrayMove(prev, oldIdx, newIdx);
            });
        }
    }

    function handleSubmit() {
        onSubmit(order.join(','));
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
            <DndContext
                id={dragContextId}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
                sensors={sensors}
            >
                <SortableContext items={order} strategy={rectSortingStrategy}>
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                            gap: 8,
                            margin: '12px 0',
                        }}
                    >
                        {order.map((id, position) => (
                            <SortableImage
                                key={id}
                                id={id}
                                src={data.images[Number(id)]}
                                position={position}
                                total={order.length}
                                disabled={loading || solved}
                                onMove={(delta) =>
                                    setOrder((previous) => {
                                        const current = previous.indexOf(id);
                                        const next = current + delta;
                                        return next < 0 || next >= previous.length
                                            ? previous
                                            : arrayMove(previous, current, next);
                                    })
                                }
                            />
                        ))}
                    </div>
                </SortableContext>
            </DndContext>
            {!solved && (
                <button
                    className="sage-primary sage-full"
                    onClick={handleSubmit}
                    disabled={loading}
                    style={{ marginTop: 8 }}
                    data-testid="submit-btn"
                >
                    {loading ? 'Checking...' : 'Submit Order'}
                </button>
            )}
        </>
    );
}
