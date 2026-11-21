import json
from datetime import timedelta

import pytest

from app.models import Attempt, Puzzle, PuzzleProgress
from app.puzzle import get_puzzle_date
from tests.test_puzzle_api import _make_user

pytestmark = pytest.mark.api
GRID = (
    "000010002005000600870000005340100026100000040000009008400000000087003090203400080"
)
ANSWER = (
    "634915872915872634872634915349158726158726349726349158491587263587263491263491587"
)


@pytest.fixture
def puzzle(db):
    p = Puzzle(
        puzzle_date=get_puzzle_date(),
        puzzle_type="sudoku",
        question=json.dumps({"grid": GRID, "prompt": "Sudoku"}),
        answer=ANSWER,
        hint="Try a corner",
    )
    db.add(p)
    db.commit()
    return p


def entries():
    return ["" if ch == "0" else ch for ch in GRID]


def login(client, db, email="player@example.com"):
    user, token = _make_user(db, email)
    client.cookies.set("session", token)
    return user


def save(client, puzzle, version=0, values=None, **extra):
    return client.put(
        f"/api/puzzle/{puzzle.id}/progress",
        json={
            "version": version,
            "question": puzzle.question,
            "entries": values if values is not None else entries(),
            **extra,
        },
    )


def test_auth_required(client, puzzle):
    assert client.get(f"/api/puzzle/{puzzle.id}/progress").status_code == 401
    assert save(client, puzzle).status_code == 401


def test_restore_and_compare_and_swap(client, db, puzzle):
    login(client, db)
    url = f"/api/puzzle/{puzzle.id}/progress"
    initial = client.get(url).json()
    assert initial["entries"] is None
    values = entries()
    values[0] = "6"
    first = save(client, puzzle, values=values)
    assert first.status_code == 200
    assert first.json()["version"] == 1
    assert client.get(url).json()["entries"] == values
    assert save(client, puzzle).status_code == 409
    assert save(client, puzzle, version=1).json()["version"] == 2
    assert client.get(url).json()["opened_at"] == initial["opened_at"]


def test_users_isolated(client, db, puzzle):
    login(client, db)
    save(client, puzzle)
    login(client, db, "other@example.com")
    assert client.get(f"/api/puzzle/{puzzle.id}/progress").json()["entries"] is None


@pytest.mark.parametrize(
    "change",
    [
        lambda e: e.pop(),
        lambda e: e.__setitem__(0, "x"),
        lambda e: e.__setitem__(4, "9"),
        lambda e: e.__setitem__(0, "12"),
    ],
)
def test_invalid_grids_rejected(client, db, puzzle, change):
    login(client, db)
    values = entries()
    change(values)
    assert save(client, puzzle, values=values).status_code == 422


@pytest.mark.parametrize("finish", ["attempt", "give-up"])
def test_completion_clears_draft_and_rejects_stale_saves(client, db, puzzle, finish):
    login(client, db)
    save(client, puzzle)
    body = {"puzzle_id": puzzle.id, "guess": ANSWER}
    assert client.post(f"/api/puzzle/{finish}", json=body).status_code == 200
    assert client.get(f"/api/puzzle/{puzzle.id}/progress").json()["completed"]
    assert db.query(PuzzleProgress).one().entries is None
    assert save(client, puzzle, version=1).status_code == 409


def test_admin_edit_invalidates_old_grid(client, db, puzzle):
    login(client, db)
    save(client, puzzle)
    old_question = puzzle.question
    puzzle.question = json.dumps({"grid": "0" * 81, "prompt": "Edited"})
    db.commit()
    assert client.get(f"/api/puzzle/{puzzle.id}/progress").json()["entries"] is None
    assert save(client, puzzle, version=1, question=old_question).status_code == 409


def test_timer_and_penalties_are_authoritative(client, db, puzzle):
    user = login(client, db)
    client.get(f"/api/puzzle/{puzzle.id}/progress")
    attempt = db.query(Attempt).filter_by(user_id=user.id).one()
    attempt.opened_at -= timedelta(hours=2)
    attempt.incorrect_guesses = 3
    attempt.hint_used = 1
    db.commit()
    opened = attempt.opened_at.isoformat()
    result = save(
        client, puzzle, opened_at="2099-01-01", incorrect_guesses=0, hint_used=0
    )
    assert result.status_code == 200
    assert result.json()["opened_at"] == opened
    assert result.json()["incorrect_guesses"] == 3
    assert result.json()["hint_used"] == 1
    assert result.json()["hint"] == puzzle.hint


def test_daily_draft_available_in_archive_and_cleanup(client, db, puzzle):
    login(client, db)
    save(client, puzzle)
    # Same puzzle ID, now accessed through the archive.
    puzzle.puzzle_date = "2020-01-01"
    db.commit()
    assert client.get(f"/api/archive/{puzzle.id}").status_code == 200
    assert (
        client.get(f"/api/puzzle/{puzzle.id}/progress").json()["entries"] == entries()
    )
    assert (
        client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": ANSWER},
        ).status_code
        == 200
    )
    assert db.query(PuzzleProgress).one().entries is None


@pytest.mark.parametrize(
    "kind,question,good,bad",
    [
        (
            "crossword",
            {"layout": ["..", ".#"]},
            ["A", "", "B", ""],
            ["A", "", "B", "X"],
        ),
        (
            "codeword",
            {"cells": [[1, 2], [0, 1]], "givens": {"1": "A"}},
            {"1": "A", "2": "B"},
            {"1": "A", "2": "A"},
        ),
    ],
)
def test_other_grid_types(client, db, puzzle, kind, question, good, bad):
    login(client, db)
    puzzle.puzzle_type = kind
    puzzle.question = json.dumps(question)
    db.commit()
    assert save(client, puzzle, values=good).status_code == 200
    assert save(client, puzzle, version=1, values=bad).status_code == 422


def test_future_puzzles_not_accessible(client, db, puzzle):
    login(client, db)
    puzzle.puzzle_date = "2099-01-01"
    db.commit()
    assert client.get(f"/api/puzzle/{puzzle.id}/progress").status_code == 404
