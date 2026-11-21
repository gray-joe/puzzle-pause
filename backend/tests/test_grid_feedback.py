import json
from datetime import date, timedelta

import pytest

from app.grid_feedback import grid_error_cells
from app.models import Puzzle
from app.puzzle import get_puzzle_date
from tests.test_archive import _make_user

CODEWORD = json.dumps(
    {"cells": [[1, 2, 3], [2, 0, 4], [5, 4, 6]], "givens": {"2": "A"}}
)
SUDOKU = (
    "634915872915872634872634915349158726158726349726349158491587263587263491263491587"
)


def test_codeword_marks_rejected_words_not_reference_differences(monkeypatch):
    monkeypatch.setattr(
        "app.grid_feedback.is_dictionary_word", lambda word: word != "xab"
    )
    assert grid_error_cells("codeword", CODEWORD, "CATA#OBOW", "XATA#OBOW") == [0, 3, 6]
    assert grid_error_cells("codeword", CODEWORD, "CATA#OBOW", "CATA#OBOY") == []


@pytest.mark.parametrize(
    "guess, expected",
    [
        ("CATB#OBOW", [1, 3, 6]),
        ("CATA#OBOC", [0, 8]),
        ("CETE#OBOW", [1, 3]),
        ("CATAXOBOW", [4]),
    ],
)
def test_codeword_marks_inconsistent_codes_and_givens(monkeypatch, guess, expected):
    monkeypatch.setattr("app.grid_feedback.is_dictionary_word", lambda word: True)
    assert grid_error_cells("codeword", CODEWORD, "CATA#OBOW", guess) == expected


@pytest.mark.parametrize(
    "kind, question, answer, guess, expected",
    [
        ("crossword", "{}", "CATA#OBOW", "xata#obow", [0]),
        ("sudoku", "{}", SUDOKU, "1" + SUDOKU[1:], [0]),
        ("sudoku", "{}", SUDOKU, "1", []),
        ("word", "Text", "hello", "wrong", []),
        ("codeword", CODEWORD, "CATA#OBOW", "short", []),
    ],
)
def test_feedback_boundaries(kind, question, answer, guess, expected):
    assert grid_error_cells(kind, question, answer, guess) == expected


@pytest.mark.parametrize(
    "question", ["not json", "{}", '{"cells": [[]], "givens": {}}']
)
def test_malformed_legacy_codeword_has_no_feedback(question):
    assert grid_error_cells("codeword", question, "", "") == []


@pytest.mark.parametrize("archive", [False, True])
@pytest.mark.parametrize("signed_in", [False, True])
@pytest.mark.parametrize("kind", ["crossword", "sudoku", "codeword"])
def test_attempt_feedback_is_submission_only(client, db, archive, signed_in, kind):
    if signed_in:
        _, token = _make_user(db)
        client.headers["Authorization"] = f"Bearer {token}"
    today = date.fromisoformat(get_puzzle_date())
    question = (
        CODEWORD
        if kind == "codeword"
        else json.dumps(
            {"prompt": "Fill it", "grid": "0" + SUDOKU[1:]}
            if kind == "sudoku"
            else {
                "prompt": "Fill it",
                "layout": ["...", ".#.", "..."],
                "clues": {
                    "across": {"1": "Pet", "3": "Ribbon"},
                    "down": {"1": "Taxi", "2": "Pull"},
                },
            }
        )
    )
    answer = SUDOKU if kind == "sudoku" else "CATA#OBOW"
    puzzle = Puzzle(
        puzzle_date=(today - timedelta(days=int(archive))).isoformat(),
        puzzle_type=kind,
        puzzle_name="Grid",
        question=question,
        answer=answer,
    )
    db.add(puzzle)
    db.commit()
    detail = f"/api/archive/{puzzle.id}" if archive else "/api/puzzle/today"
    payload = client.get(detail).json()
    assert not payload.get("answer")
    assert "error_cells" not in payload
    path = f"/api/archive/{puzzle.id}/attempt" if archive else "/api/puzzle/attempt"
    wrong = "1" + answer[1:] if kind == "sudoku" else "X" + answer[1:]
    response = client.post(path, json={"puzzle_id": puzzle.id, "guess": wrong})
    assert response.status_code == 200
    payload = response.json()
    assert payload["correct"] is False
    assert 0 in payload["error_cells"]
    assert not payload.get("answer")
    assert not payload.get("question")
    correct = "CATA#OBOY" if kind == "codeword" else answer
    payload = client.post(path, json={"puzzle_id": puzzle.id, "guess": correct}).json()
    assert payload["correct"] is True
    assert payload["error_cells"] == []
