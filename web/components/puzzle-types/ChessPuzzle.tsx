'use client';

import { useEffect, useMemo, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Puzzle } from '@/lib/api';
import { parseChessQuestion } from '@/lib/chessHelpers';
import ChessBoardView, { ChessTurnBanner } from './ChessBoardView';

const PROMOTIONS = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' } as const;
type Promotion = keyof typeof PROMOTIONS;

interface Props {
    puzzle: Puzzle;
    solved: boolean;
    onSubmit: (guess: string) => void;
    loading: boolean;
}

export default function ChessPuzzle({ puzzle, solved, onSubmit, loading }: Props) {
    const data = parseChessQuestion(puzzle.question);
    const puzzleFen = data?.fen ?? '';
    const [positionFen, setPositionFen] = useState(puzzleFen);
    const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
    const [selectedMove, setSelectedMove] = useState('');
    const [promotionTarget, setPromotionTarget] = useState<Square | null>(null);

    useEffect(() => {
        setPositionFen(puzzleFen);
        setSelectedSquare(null);
        setSelectedMove('');
        setPromotionTarget(null);
    }, [puzzleFen]);

    const squareStyles = useMemo(() => {
        const styles: Record<string, React.CSSProperties> = {};

        if (selectedMove) {
            styles[selectedMove.slice(0, 2)] = {
                background: 'rgba(255, 215, 0, 0.45)',
            };
            styles[selectedMove.slice(2, 4)] = {
                background: 'rgba(255, 215, 0, 0.65)',
            };
            return styles;
        }

        if (!selectedSquare || !data) return styles;

        styles[selectedSquare] = {
            background: 'rgba(255, 215, 0, 0.65)',
        };

        try {
            const board = new Chess(data.fen);
            for (const move of board.moves({ square: selectedSquare, verbose: true })) {
                styles[move.to] = {
                    background:
                        'radial-gradient(circle, rgba(255, 215, 0, 0.65) 22%, transparent 24%)',
                };
            }
        } catch {
            return styles;
        }

        return styles;
    }, [data, selectedMove, selectedSquare]);

    if (!data) {
        return (
            <div className="puzzle-box" data-testid="puzzle-question">
                Invalid chess puzzle data.
            </div>
        );
    }

    function handleSquareClick({ square }: { piece: unknown; square: string }) {
        if (loading || solved || !data || promotionTarget) return;

        const clickedSquare = square as Square;
        let board: Chess;
        try {
            board = new Chess(data.fen);
        } catch {
            return;
        }

        if (selectedMove) {
            setSelectedMove('');
            setPositionFen(data.fen);
            setSelectedSquare(null);
        }

        const clickedPiece = board.get(clickedSquare);
        if (clickedPiece?.color === board.turn()) {
            setSelectedSquare(clickedSquare);
            return;
        }

        if (!selectedSquare || selectedMove) return;

        const candidates = board.moves({ square: selectedSquare, verbose: true });
        const move = candidates.find((candidate) => candidate.to === clickedSquare);
        if (!move) return;
        if (move.promotion) setPromotionTarget(clickedSquare);
        else previewMove(selectedSquare, clickedSquare);
    }

    function previewMove(from: Square, to: Square, promotion?: Promotion) {
        const board = new Chess(puzzleFen);
        const move = board.move({ from, to, promotion });
        setSelectedMove(move.from + move.to + (move.promotion ?? ''));
        setPositionFen(board.fen());
        setSelectedSquare(null);
        setPromotionTarget(null);
    }

    function resetMove() {
        setPositionFen(puzzleFen);
        setSelectedSquare(null);
        setSelectedMove('');
        setPromotionTarget(null);
    }

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!selectedMove) return;
        onSubmit(selectedMove);
        resetMove();
    }

    return (
        <>
            <div className="sage-panel sage-chess" data-testid="puzzle-question">
                <ChessTurnBanner fen={data.fen} />
                <ChessBoardView
                    fen={positionFen}
                    onSquareClick={handleSquareClick}
                    squareStyles={squareStyles}
                    boardWidth={440}
                />
                {!solved && (
                    <div
                        className="muted"
                        data-testid="selected-move"
                        aria-live="polite"
                        style={{ marginTop: 12 }}
                    >
                        {selectedMove
                            ? `Selected move: ${selectedMove}`
                            : promotionTarget
                              ? 'Choose a promotion piece.'
                              : selectedSquare
                                ? `Selected ${selectedSquare}. Choose a destination.`
                                : 'Select a piece, then choose its destination.'}
                    </div>
                )}
            </div>
            {promotionTarget && selectedSquare && (
                <div className="sage-actions" role="group" aria-label="Promote pawn">
                    {(Object.keys(PROMOTIONS) as Promotion[]).map((piece) => (
                        <button
                            className="sage-secondary"
                            type="button"
                            key={piece}
                            onClick={() => previewMove(selectedSquare, promotionTarget, piece)}
                        >
                            {PROMOTIONS[piece]}
                        </button>
                    ))}
                    <button className="sage-quiet" type="button" onClick={resetMove}>
                        Cancel
                    </button>
                </div>
            )}
            {!solved && (
                <form className="sage-actions" onSubmit={handleSubmit}>
                    <button
                        type="submit"
                        className="sage-primary"
                        disabled={loading || !selectedMove}
                        data-testid="submit-btn"
                    >
                        {loading ? 'Checking...' : 'Check move'}
                    </button>
                    {selectedMove && (
                        <button
                            type="button"
                            className="sage-secondary"
                            onClick={resetMove}
                            disabled={loading}
                            data-testid="reset-move-btn"
                        >
                            Reset move
                        </button>
                    )}
                </form>
            )}
        </>
    );
}
