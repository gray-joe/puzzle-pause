import json
from datetime import date, timedelta

import pytest

from app.countdown import check_countdown_answer
from app.models import Puzzle
from app.puzzle import get_puzzle_date

QUESTION = json.dumps(
    {"target": 306, "numbers": [75, 50, 6, 3, 2, 1], "operators": ["+", "-", "×", "÷"]}
)


@pytest.mark.unit
@pytest.mark.parametrize(
    ("tokens", "correct"),
    [
        (["50", "×", "6", "+", "3", "*", "2"], True),
        (["6", "*", "(", "50", "+", "1", ")"], True),
        (["306"], False),
        (["50", "*", "6", "+", "6"], False),
        (["3", "0", "6"], False),
        (["75", "+", "50"], False),
        (["50", "/", "(", "3", "-", "3", ")"], False),
        (["2", "**", "3"], False),
        (["2", "*", "*", "3"], False),
        (["__import__('os')"], False),
        (["1e999999999"], False),
        (["(", "50"], False),
        ([True], False),
        ([], False),
    ],
)
def test_countdown_checks_tiles_and_expression(tokens, correct):
    assert check_countdown_answer(QUESTION, json.dumps(tokens)) is correct


@pytest.mark.unit
def test_countdown_rejects_plain_target_and_disallowed_operators():
    assert not check_countdown_answer(QUESTION, "306")
    restricted = json.dumps({"target": 6, "numbers": [2, 3], "operators": ["+"]})
    assert not check_countdown_answer(restricted, '["2","*","3"]')
    duplicate = json.dumps({"target": 6, "numbers": [3, 3], "operators": ["+"]})
    assert check_countdown_answer(duplicate, '["3","+","3"]')
    decimal = json.dumps({"target": 0.3, "numbers": [0.1, 0.2], "operators": ["+"]})
    assert check_countdown_answer(decimal, '["0.1","+","0.2"]')


@pytest.mark.api
@pytest.mark.parametrize("archive", [False, True])
def test_countdown_api_requires_expression(client, db, archive):
    day = get_puzzle_date()
    if archive:
        day = (date.fromisoformat(day) - timedelta(days=1)).isoformat()
    puzzle = Puzzle(
        puzzle_date=day, puzzle_type="countdown", question=QUESTION, answer="306"
    )
    db.add(puzzle)
    db.commit()
    endpoint = f"/api/archive/{puzzle.id}/attempt" if archive else "/api/puzzle/attempt"
    for guess, expected in [("306", False), ('["50","*","6","+","3","*","2"]', True)]:
        response = client.post(endpoint, json={"puzzle_id": puzzle.id, "guess": guess})
        assert response.status_code == 200
        assert response.json()["correct"] is expected
