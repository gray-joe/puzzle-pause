'use client';

import { useRef, useState } from 'react';
import { Puzzle } from '@/lib/api';
import { parseQuestion } from './parseQuestion';

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (guess: string) => void;
    onResetBoard?: () => void;
    loading: boolean;
    hint: string | null;
}

interface ConnectionsData {
    prompt: string;
    items: string[];
    categories?: string[];
}

export default function ConnectionsPuzzle({
    puzzle,
    solved,
    onSubmit,
    onResetBoard,
    loading,
    hint,
}: Props) {
    const data = parseQuestion<ConnectionsData>(puzzle.question);
    const [groups, setGroups] = useState<number[][]>([]);
    const [selected, setSelected] = useState<number[]>([]);
    const itemButtons = useRef<(HTMLButtonElement | null)[]>([]);
    const submit = useRef<HTMLButtonElement>(null);
    const focusAfterGroup = useRef<HTMLButtonElement>(null);
    const groupCount = puzzle.total_hints || data?.categories?.length || 3;
    const groupSize = (data?.items.length ?? 0) / groupCount;

    if (!data || !Array.isArray(data.items) || !Number.isInteger(groupSize) || groupSize < 1) {
        return (
            <div className="error" data-testid="puzzle-question">
                Invalid puzzle data.
            </div>
        );
    }
    const items = data.items;
    const disabled = solved || loading;

    function toggleItem(index: number) {
        setSelected((current) =>
            current.includes(index)
                ? current.filter((item) => item !== index)
                : current.length < groupSize
                  ? [...current, index]
                  : current
        );
    }

    function stageGroup() {
        if (disabled || selected.length !== groupSize) return;
        const next = [...groups, selected];
        setGroups(next);
        setSelected([]);
        requestAnimationFrame(() => {
            const remaining = items.findIndex(
                (_, index) => !next.some((group) => group.includes(index))
            );
            (remaining < 0 ? submit.current : itemButtons.current[remaining])?.focus();
        });
    }

    function editGroup(index: number) {
        if (disabled || selected.length) return;
        const group = groups[index];
        setSelected(group);
        setGroups(groups.filter((_, i) => i !== index));
        requestAnimationFrame(() => focusAfterGroup.current?.focus());
    }

    function handleSubmit() {
        if (disabled || groups.length !== groupCount) return;
        onSubmit(groups.map((group) => [...group].sort((a, b) => a - b).join(',')).join('|'));
    }

    return (
        <>
            <div className="sage-panel">
                <p className="sage-puzzle-prompt" data-testid="puzzle-question">
                    {data.prompt}
                </p>
                <div className="sage-between sage-board-status" role="status">
                    <strong className="sage-solved">
                        {groups.length} / {groupCount} groups
                    </strong>
                    <span>
                        {selected.length} / {groupSize} selected
                    </span>
                </div>
                <div className="sage-connection-groups">
                    {groups.map((group, index) => (
                        <div
                            key={group
                                .slice()
                                .sort((a, b) => a - b)
                                .join(',')}
                            className="sage-connection-group"
                        >
                            <div>
                                <strong>Group {index + 1}</strong>
                                <div className="sage-caption">
                                    {group.map((item) => items[item]).join(' · ')}
                                </div>
                            </div>
                            <button
                                type="button"
                                className="sage-quiet"
                                onClick={() => editGroup(index)}
                                disabled={disabled || selected.length > 0}
                                aria-label={'Edit group ' + (index + 1)}
                            >
                                Edit
                            </button>
                        </div>
                    ))}
                </div>
                <div className="sage-connection-grid" aria-label="Phrases to group">
                    {items.map((item, index) =>
                        groups.some((group) => group.includes(index)) ? null : (
                            <button
                                key={index}
                                type="button"
                                ref={(element) => {
                                    itemButtons.current[index] = element;
                                }}
                                disabled={
                                    disabled ||
                                    (selected.length === groupSize && !selected.includes(index))
                                }
                                aria-pressed={selected.includes(index)}
                                onClick={() => toggleItem(index)}
                            >
                                {item}
                            </button>
                        )
                    )}
                </div>
                {!solved && (
                    <div className="sage-actions">
                        {groups.length < groupCount && (
                            <button
                                type="button"
                                className="sage-secondary"
                                ref={focusAfterGroup}
                                onClick={stageGroup}
                                disabled={loading || selected.length !== groupSize}
                            >
                                Group selected
                            </button>
                        )}
                        <button
                            type="button"
                            className="sage-secondary"
                            disabled={loading || (groups.length === 0 && selected.length === 0)}
                            onClick={(event) => {
                                setGroups([]);
                                setSelected([]);
                                onResetBoard?.();
                                if (event.detail === 0)
                                    requestAnimationFrame(() => itemButtons.current[0]?.focus());
                            }}
                        >
                            Reset board
                        </button>
                    </div>
                )}
                {hint && (
                    <p className="sage-board-status" role="status" data-testid="connections-hints">
                        Categories revealed: {hint.split('|').join(', ')}.
                    </p>
                )}
            </div>
            {!solved && (
                <button
                    type="button"
                    ref={submit}
                    className="sage-primary sage-full sage-puzzle-submit"
                    onClick={handleSubmit}
                    disabled={loading || groups.length !== groupCount}
                    data-testid="submit-btn"
                >
                    {loading ? 'Checking…' : 'Check groups'}
                    <span aria-hidden="true">→</span>
                </button>
            )}
        </>
    );
}
