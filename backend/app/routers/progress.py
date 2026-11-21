"""Account autosave for grid puzzles (daily and archive share one draft)."""

import json
import re

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import exists
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..auth import require_user
from ..database import get_db
from ..models import Attempt, Puzzle, PuzzleProgress
from ..puzzle import get_puzzle_date
from .puzzle import _ensure_attempt, limiter

router = APIRouter(prefix="/puzzle", tags=["progress"])


class ProgressRequest(BaseModel):
    version: int = Field(ge=0)
    question: str = Field(max_length=30000)
    entries: list[str] | dict[str, str] = Field(max_length=2500)


def validate_entries(puzzle: Puzzle, entries):
    data = json.loads(puzzle.question)
    if puzzle.puzzle_type == "sudoku":
        grid = data["grid"]
        valid = (
            isinstance(entries, list)
            and len(entries) == 81
            and all(
                isinstance(ch, str)
                and (ch == grid[i] if grid[i] != "0" else re.fullmatch(r"[1-9]?", ch))
                for i, ch in enumerate(entries)
            )
        )
    elif puzzle.puzzle_type == "crossword":
        layout = "".join(data["layout"])
        valid = (
            isinstance(entries, list)
            and len(entries) == len(layout)
            and all(
                isinstance(ch, str)
                and (ch == "" if layout[i] == "#" else re.fullmatch(r"[A-Z]?", ch))
                for i, ch in enumerate(entries)
            )
        )
    else:
        codes = {str(code) for row in data["cells"] for code in row if code}
        givens = data.get("givens", {})
        valid = (
            isinstance(entries, dict)
            and set(entries) <= codes
            and all(re.fullmatch(r"[A-Z]", ch) for ch in entries.values())
            and len(set(entries.values())) == len(entries)
            and all(entries.get(str(code)) == ch for code, ch in givens.items())
        )
    if not valid:
        raise HTTPException(422, "Invalid progress entries")


def clear_progress(db: Session, user_id: int, puzzle_id: int):
    # Keep the version tombstone: stale tabs must not resurrect a completed draft.
    db.query(PuzzleProgress).filter_by(user_id=user_id, puzzle_id=puzzle_id).update(
        {
            PuzzleProgress.entries: None,
            PuzzleProgress.version: PuzzleProgress.version + 1,
        },
        synchronize_session=False,
    )


def context(puzzle_id, user, db):
    puzzle = (
        db.query(Puzzle)
        .filter(
            Puzzle.id == puzzle_id,
            Puzzle.puzzle_date <= get_puzzle_date(),
            Puzzle.puzzle_type.in_(("sudoku", "crossword", "codeword")),
        )
        .first()
    )
    if not puzzle:
        raise HTTPException(404, "Puzzle not found")
    attempt = _ensure_attempt(user.id, puzzle.id, db)
    draft = (
        db.query(PuzzleProgress).filter_by(user_id=user.id, puzzle_id=puzzle.id).first()
    )
    if not draft:
        draft = PuzzleProgress(
            user_id=user.id, puzzle_id=puzzle.id, question=puzzle.question
        )
        db.add(draft)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            draft = (
                db.query(PuzzleProgress)
                .filter_by(user_id=user.id, puzzle_id=puzzle.id)
                .one()
            )
    return puzzle, attempt, draft


def response(puzzle, attempt, draft):
    completed = bool(attempt.solved or attempt.gave_up)
    return {
        "version": draft.version,
        "question": puzzle.question,
        "entries": json.loads(draft.entries)
        if draft.entries and draft.question == puzzle.question and not completed
        else None,
        "completed": completed,
        "opened_at": attempt.opened_at.isoformat() if attempt.opened_at else None,
        "incorrect_guesses": attempt.incorrect_guesses,
        "hint_used": attempt.hint_used,
        "hint": puzzle.hint if attempt.hint_used else None,
    }


@router.get("/{puzzle_id}/progress")
@limiter.limit("60/minute")
def get_progress(
    request: Request,
    puzzle_id: int,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    puzzle, attempt, draft = context(puzzle_id, user, db)
    return response(puzzle, attempt, draft)


@router.put("/{puzzle_id}/progress")
@limiter.limit("120/minute")
def save_progress(
    request: Request,
    puzzle_id: int,
    body: ProgressRequest,
    user=Depends(require_user),
    db: Session = Depends(get_db),
):
    puzzle, attempt, draft = context(puzzle_id, user, db)
    if attempt.solved or attempt.gave_up:
        raise HTTPException(409, "Puzzle already completed; reload to see the result")
    if body.question != puzzle.question:
        raise HTTPException(409, "Puzzle has changed; reload before continuing")
    validate_entries(puzzle, body.entries)
    unfinished = exists().where(
        Attempt.user_id == user.id,
        Attempt.puzzle_id == puzzle.id,
        Attempt.solved == 0,
        Attempt.gave_up == 0,
    )
    updated = (
        db.query(PuzzleProgress)
        .filter(
            PuzzleProgress.id == draft.id,
            PuzzleProgress.version == body.version,
            unfinished,
        )
        .update(
            {
                PuzzleProgress.entries: json.dumps(body.entries),
                PuzzleProgress.question: puzzle.question,
                PuzzleProgress.version: PuzzleProgress.version + 1,
            },
            synchronize_session=False,
        )
    )
    if not updated:
        db.rollback()
        raise HTTPException(
            409, "Progress changed on another device; choose which copy to keep"
        )
    db.commit()
    db.refresh(draft)
    return response(puzzle, attempt, draft)
