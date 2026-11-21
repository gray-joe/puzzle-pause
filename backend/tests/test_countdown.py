import json
from datetime import date, datetime, timedelta

import pytest

from app.countdown import check_countdown_answer
from app.auth import create_jwt
from app.models import Puzzle, User
from app.models import Session as UserSession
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
@pytest.mark.parametrize("signed_in", [False, True])
def test_running_total_hint_is_charged_without_text_hint(
    client, db, archive, signed_in
):
    day = date.fromisoformat(get_puzzle_date()) - timedelta(days=int(archive))
    puzzle = Puzzle(
        puzzle_date=day.isoformat(),
        puzzle_type="countdown",
        question=QUESTION,
        answer="306",
    )
    db.add(puzzle)
    headers = {}
    if signed_in:
        user = User(email="total@example.com")
        db.add(user)
        db.flush()
        db.add(
            UserSession(user_id=user.id, token="total", expires_at=datetime(2099, 1, 1))
        )
        headers = {"Authorization": f"Bearer {create_jwt('total')}"}
    db.commit()
    prefix = f"/api/archive/{puzzle.id}" if archive else "/api/puzzle"
    get_url = prefix if archive else f"{prefix}/today"
    initial = client.get(get_url, headers=headers).json()
    assert initial["has_hint"] and initial["total_hints"] == 1
    hint = client.post(f"{prefix}/hint", headers=headers, json={"puzzle_id": puzzle.id})
    assert hint.json()["hint"] == "Running total enabled"
    exhausted = client.post(
        f"{prefix}/hint",
        headers=headers,
        json={"puzzle_id": puzzle.id, "hints_revealed": 1},
    )
    assert exhausted.status_code == 404
    if signed_in:
        assert (
            client.get(get_url, headers=headers).json()["revealed_hint"]
            == "Running total enabled"
        )
    result = client.post(
        f"{prefix}/attempt",
        headers=headers,
        json={
            "puzzle_id": puzzle.id,
            "guess": '["50","*","6","+","3","*","2"]',
            "hints_used": 0 if signed_in else 1,
        },
    )
    assert result.json()["score"] == (80 if archive else 90)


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
