from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier

import pytest
from fastapi.testclient import TestClient

from app.auth import create_jwt
from app.main import app
from app.models import Attempt, Puzzle, User
from app.models import Session as UserSession
from app.puzzle import get_puzzle_date
from app.routers import puzzle as puzzle_routes

pytestmark = pytest.mark.api


@pytest.mark.parametrize("archive", [False, True])
@pytest.mark.parametrize(
    "actions", [("wrong", "wrong"), ("hint", "hint"), ("solve", "give-up")]
)
def test_concurrent_attempt_changes_are_serialized(db, monkeypatch, archive, actions):
    user = User(email="concurrent@example.com")
    day = get_puzzle_date()
    if archive:
        day = (datetime.fromisoformat(day) - timedelta(days=1)).date().isoformat()
    puzzle = Puzzle(
        puzzle_date=day,
        puzzle_type="clue-reveal",
        question='{"clues":["first","second","third"]}',
        answer="answer",
    )
    db.add_all([user, puzzle])
    db.flush()
    db.add(
        UserSession(
            user_id=user.id, token="concurrent", expires_at=datetime(2099, 1, 1)
        )
    )
    db.add(
        Attempt(
            user_id=user.id, puzzle_id=puzzle.id, opened_at=datetime.now(timezone.utc)
        )
    )
    db.commit()
    puzzle_id = puzzle.id
    headers = {"Authorization": f"Bearer {create_jwt('concurrent')}"}
    prefix = f"/api/archive/{puzzle_id}" if archive else "/api/puzzle"
    barrier = Barrier(2)
    ensure = puzzle_routes._ensure_attempt

    def both_read_before_lock(*args):
        attempt = ensure(*args)
        barrier.wait(timeout=10)
        return attempt

    monkeypatch.setattr(puzzle_routes, "_ensure_attempt", both_read_before_lock)

    def send(action):
        endpoint = "attempt" if action in ("wrong", "solve") else action
        with TestClient(app) as client:
            return client.post(
                f"{prefix}/{endpoint}",
                headers=headers,
                json={
                    "puzzle_id": puzzle_id,
                    "guess": "answer" if action == "solve" else "wrong",
                },
            )

    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(send, actions))
    assert all(response.status_code == 200 for response in responses)
    db.expire_all()
    attempt = db.query(Attempt).one()
    if actions[0] == "wrong":
        assert attempt.incorrect_guesses == 2
        assert sorted(
            response.json()["incorrect_guesses"] for response in responses
        ) == [1, 2]
    elif actions[0] == "hint":
        assert attempt.hint_used == 2
        assert {response.json()["hint"] for response in responses} == {
            "second",
            "third",
        }
    else:
        assert bool(attempt.solved) != bool(attempt.gave_up)
        assert all(
            response.json()["solved"] == bool(attempt.solved) for response in responses
        )
        assert all(
            response.json()["gave_up"] == bool(attempt.gave_up)
            for response in responses
        )
        monkeypatch.setattr(puzzle_routes, "_ensure_attempt", ensure)
        assert send("hint").status_code == 409
        db.refresh(attempt)
        assert attempt.hint_used == 0
