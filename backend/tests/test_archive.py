import json
from datetime import date, datetime, timedelta, timezone

import pytest

from app.auth import create_jwt, generate_token
from app.models import Attempt, Puzzle, PuzzleCompletionEvent, User
from app.models import Session as SessionModel

pytestmark = pytest.mark.api


def _make_user(db, email="user@example.com"):
    user = User(email=email)
    db.add(user)
    db.flush()
    token = generate_token(32)
    session = SessionModel(
        user_id=user.id, token=token, expires_at=datetime(2099, 1, 1)
    )
    db.add(session)
    db.commit()
    return user, create_jwt(token)


def _make_puzzle(db, days_ago=1, answer="hello"):
    puzzle_date = (date.today() - timedelta(days=days_ago)).isoformat()
    puzzle = Puzzle(
        puzzle_date=puzzle_date,
        puzzle_type="word",
        puzzle_name="Archive Puzzle",
        question="What is the word?",
        answer=answer,
        hint="A hint",
        explanation="The clue asks for hello.",
    )
    db.add(puzzle)
    db.commit()
    db.refresh(puzzle)
    return puzzle


def _make_connections_puzzle(db, days_ago=1):
    puzzle_date = (date.today() - timedelta(days=days_ago)).isoformat()
    question = '{"prompt":"Group these:","items":["Cobra","Mamba","Java","Ruby"],"categories":["Snakes","Languages"]}'
    puzzle = Puzzle(
        puzzle_date=puzzle_date,
        puzzle_type="connections",
        puzzle_name="Archive Connections",
        question=question,
        answer="0,1|2,3",
    )
    db.add(puzzle)
    db.commit()
    db.refresh(puzzle)
    return puzzle


@pytest.mark.parametrize("signed_in", [False, True])
def test_archive_hides_unpurchased_hint(client, db, signed_in):
    puzzle = _make_puzzle(db)
    cookies = {}
    if signed_in:
        _, token = _make_user(db)
        cookies = {"session": token}
    for endpoint in ("/api/archive", f"/api/archive/{puzzle.id}"):
        response = client.get(endpoint, cookies=cookies)
        data = (
            response.json()[0] if isinstance(response.json(), list) else response.json()
        )
        assert data["hint"] is None
        assert data["has_hint"] is True
        assert puzzle.hint not in response.text
    revealed = client.post(f"/api/archive/{puzzle.id}/hint", cookies=cookies)
    assert revealed.json()["hint"] == puzzle.hint
    if signed_in:
        restored = client.get(f"/api/archive/{puzzle.id}", cookies=cookies)
        assert restored.json()["revealed_hint"] == puzzle.hint
        assert restored.json()["attempt"]["hint_used"] == 1


class TestArchiveList:
    def test_lists_past_puzzles(self, client, db):
        _make_puzzle(db, days_ago=1)
        _make_puzzle(db, days_ago=2)
        resp = client.get("/api/archive")
        assert resp.status_code == 200
        assert len(resp.json()) == 2

    def test_excludes_today(self, client, db):
        today = date.today().isoformat()
        puzzle = Puzzle(
            puzzle_date=today,
            puzzle_type="word",
            puzzle_name="Today",
            question="Q",
            answer="A",
        )
        db.add(puzzle)
        db.commit()
        resp = client.get("/api/archive")
        assert resp.status_code == 200
        assert len(resp.json()) == 0

    def test_answer_not_in_response(self, client, db):
        _make_puzzle(db, days_ago=1, answer="secret")
        resp = client.get("/api/archive")
        assert "secret" not in resp.text
        assert "answer" not in resp.json()[0]

    def test_solved_indicator_for_auth_user(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1)
        user, jwt = _make_user(db)
        attempt = Attempt(user_id=user.id, puzzle_id=puzzle.id, solved=1, score=80)
        db.add(attempt)
        db.commit()

        resp = client.get("/api/archive", cookies={"session": jwt})
        assert resp.json()[0]["solved"] is True

    def test_solved_none_for_guest(self, client, db):
        _make_puzzle(db, days_ago=1)
        resp = client.get("/api/archive")
        assert resp.json()[0]["solved"] is None

    def test_unsolved_false_for_auth_user(self, client, db):
        _make_puzzle(db, days_ago=1)
        _, jwt = _make_user(db)
        resp = client.get("/api/archive", cookies={"session": jwt})
        assert resp.json()[0]["solved"] is False

    def test_ordered_by_date_desc(self, client, db):
        _make_puzzle(db, days_ago=5)
        _make_puzzle(db, days_ago=1)
        _make_puzzle(db, days_ago=3)
        resp = client.get("/api/archive")
        dates = [p["puzzle_date"] for p in resp.json()]
        assert dates == sorted(dates, reverse=True)

    def test_supports_limit_and_offset(self, client, db):
        newest = _make_puzzle(db, days_ago=1)
        middle = _make_puzzle(db, days_ago=2)
        _make_puzzle(db, days_ago=3)

        resp = client.get("/api/archive?limit=1&offset=1")

        assert resp.status_code == 200
        assert [p["id"] for p in resp.json()] == [middle.id]
        assert resp.json()[0]["id"] != newest.id

    def test_filters_solved_for_auth_user(self, client, db):
        solved = _make_puzzle(db, days_ago=1)
        _make_puzzle(db, days_ago=2)
        user, jwt = _make_user(db)
        db.add(Attempt(user_id=user.id, puzzle_id=solved.id, solved=1, score=80))
        db.commit()

        resp = client.get("/api/archive?status=solved", cookies={"session": jwt})

        assert resp.status_code == 200
        assert [p["id"] for p in resp.json()] == [solved.id]

    def test_auth_filter_preserves_global_puzzle_number(self, client, db):
        oldest = _make_puzzle(db, days_ago=3)
        _make_puzzle(db, days_ago=2)
        newest = _make_puzzle(db, days_ago=1)
        user, jwt = _make_user(db)
        db.add(Attempt(user_id=user.id, puzzle_id=newest.id, solved=1, score=80))
        db.commit()

        resp = client.get("/api/archive?status=solved", cookies={"session": jwt})

        assert resp.status_code == 200
        assert resp.json()[0]["id"] == newest.id
        assert resp.json()[0]["puzzle_number"] == 3
        assert oldest.id != newest.id

    def test_filters_unsolved_for_auth_user(self, client, db):
        solved = _make_puzzle(db, days_ago=1)
        unsolved = _make_puzzle(db, days_ago=2)
        user, jwt = _make_user(db)
        db.add(Attempt(user_id=user.id, puzzle_id=solved.id, solved=1, score=80))
        db.commit()

        resp = client.get("/api/archive?status=unsolved", cookies={"session": jwt})

        assert resp.status_code == 200
        assert [p["id"] for p in resp.json()] == [unsolved.id]

    def test_filters_solved_for_guest_session(self, client, db):
        solved = _make_puzzle(db, days_ago=1)
        _make_puzzle(db, days_ago=2)
        db.add(
            PuzzleCompletionEvent(
                puzzle_id=solved.id,
                guest_session_id="guest-123",
                completed_at=datetime.now(timezone.utc),
                source="archive",
            )
        )
        db.commit()

        resp = client.get(
            "/api/archive?status=solved", cookies={"guest_session": "guest-123"}
        )

        assert resp.status_code == 200
        assert [p["id"] for p in resp.json()] == [solved.id]

    def test_guest_filter_preserves_global_puzzle_number(self, client, db):
        _make_puzzle(db, days_ago=3)
        _make_puzzle(db, days_ago=2)
        newest = _make_puzzle(db, days_ago=1)
        db.add(
            PuzzleCompletionEvent(
                puzzle_id=newest.id,
                guest_session_id="guest-123",
                completed_at=datetime.now(timezone.utc),
                source="archive",
            )
        )
        db.commit()

        resp = client.get(
            "/api/archive?status=solved", cookies={"guest_session": "guest-123"}
        )

        assert resp.status_code == 200
        assert resp.json()[0]["id"] == newest.id
        assert resp.json()[0]["puzzle_number"] == 3

    def test_guest_give_up_is_not_filtered_as_solved(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1)
        db.add(
            PuzzleCompletionEvent(
                puzzle_id=puzzle.id,
                guest_session_id="guest-123",
                completed_at=datetime.now(timezone.utc),
                source="archive",
                gave_up=1,
            )
        )
        db.commit()

        solved = client.get(
            "/api/archive?status=solved", cookies={"guest_session": "guest-123"}
        )
        unsolved = client.get(
            "/api/archive?status=unsolved", cookies={"guest_session": "guest-123"}
        )

        assert solved.json() == []
        assert [row["id"] for row in unsolved.json()] == [puzzle.id]


class TestRandomUncompletedArchivePuzzle:
    def test_returns_only_uncompleted_puzzle_for_auth_user(self, client, db):
        solved = _make_puzzle(db, days_ago=1)
        gave_up = _make_puzzle(db, days_ago=2)
        uncompleted = _make_puzzle(db, days_ago=3)
        user, jwt = _make_user(db)
        db.add_all(
            [
                Attempt(user_id=user.id, puzzle_id=solved.id, solved=1, score=80),
                Attempt(user_id=user.id, puzzle_id=gave_up.id, gave_up=1, score=0),
            ]
        )
        db.commit()

        resp = client.get("/api/archive/random-uncompleted", cookies={"session": jwt})

        assert resp.status_code == 200
        assert resp.json() == {"puzzle_id": uncompleted.id}

    def test_returns_only_uncompleted_puzzle_for_guest(self, client, db):
        completed = _make_puzzle(db, days_ago=1)
        uncompleted = _make_puzzle(db, days_ago=2)
        db.add(
            PuzzleCompletionEvent(
                puzzle_id=completed.id,
                guest_session_id="guest-123",
                completed_at=datetime.now(timezone.utc),
                source="archive",
            )
        )
        db.commit()

        resp = client.get(
            "/api/archive/random-uncompleted",
            cookies={"guest_session": "guest-123"},
        )

        assert resp.status_code == 200
        assert resp.json() == {"puzzle_id": uncompleted.id}

    def test_returns_null_when_every_puzzle_is_completed(self, client, db):
        puzzle = _make_puzzle(db)
        user, jwt = _make_user(db)
        db.add(Attempt(user_id=user.id, puzzle_id=puzzle.id, solved=1, score=80))
        db.commit()

        resp = client.get("/api/archive/random-uncompleted", cookies={"session": jwt})

        assert resp.status_code == 200
        assert resp.json() == {"puzzle_id": None}


@pytest.mark.parametrize("puzzle_type", ["word", "math", "choice", "ladder"])
def test_archive_timer_starts_on_first_open(client, db, puzzle_type):
    puzzle = _make_puzzle(db)
    puzzle.puzzle_type = puzzle_type
    db.commit()
    _, token = _make_user(db)
    cookies = {"session": token}
    first = client.get(f"/api/archive/{puzzle.id}", cookies=cookies)
    assert first.status_code == 200
    assert first.json()["attempt"]["opened_at"] is not None
    attempt = db.query(Attempt).one()
    attempt.opened_at = datetime.now(timezone.utc) - timedelta(minutes=45)
    db.commit()
    second = client.get(f"/api/archive/{puzzle.id}", cookies=cookies)
    assert second.json()["attempt"]["opened_at"] == attempt.opened_at.isoformat()
    solved = client.post(
        f"/api/archive/{puzzle.id}/attempt",
        json={"puzzle_id": puzzle.id, "guess": puzzle.answer},
        cookies=cookies,
    )
    assert solved.json()["score"] == 40


class TestArchiveGet:
    def test_returns_puzzle(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1)
        resp = client.get(f"/api/archive/{puzzle.id}")
        assert resp.status_code == 200
        assert resp.json()["id"] == puzzle.id

    def test_returns_completion_stats(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1)
        solved_user, _ = _make_user(db, "solved@example.com")
        unsolved_user, _ = _make_user(db, "unsolved@example.com")
        opened_at = datetime(2026, 1, 1, 10, 0, tzinfo=timezone.utc)
        db.add_all(
            [
                Attempt(
                    user_id=solved_user.id,
                    puzzle_id=puzzle.id,
                    solved=1,
                    opened_at=opened_at,
                    completed_at=opened_at + timedelta(seconds=90),
                    score=75,
                ),
                Attempt(
                    user_id=unsolved_user.id,
                    puzzle_id=puzzle.id,
                    solved=0,
                    opened_at=opened_at,
                ),
            ]
        )
        db.commit()

        resp = client.get(f"/api/archive/{puzzle.id}")

        assert resp.status_code == 200
        assert resp.json()["completion_stats"] == {
            "completed_users": 1,
            "completion_percentage": 50,
            "average_seconds": 90,
            "average_score": 75,
        }

    def test_completion_stats_exclude_benchmark_accounts(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1)
        real_user, _ = _make_user(db, "real@example.com")
        bot_user, _ = _make_user(db, "bench-1-claude@benchmark.puzzlepause.invalid")
        opened_at = datetime(2026, 1, 1, 10, 0, tzinfo=timezone.utc)
        db.add_all(
            [
                Attempt(
                    user_id=real_user.id,
                    puzzle_id=puzzle.id,
                    solved=1,
                    opened_at=opened_at,
                    completed_at=opened_at + timedelta(seconds=90),
                    score=75,
                ),
                # Wildly different score/time, so any leak into the aggregate is visible.
                Attempt(
                    user_id=bot_user.id,
                    puzzle_id=puzzle.id,
                    solved=1,
                    opened_at=opened_at,
                    completed_at=opened_at + timedelta(seconds=3),
                    score=100,
                ),
            ]
        )
        db.commit()

        resp = client.get(f"/api/archive/{puzzle.id}")

        assert resp.status_code == 200
        # Identical to the stats without the bot attempt: 100% of 1 real player, its own numbers.
        assert resp.json()["completion_stats"] == {
            "completed_users": 1,
            "completion_percentage": 100,
            "average_seconds": 90,
            "average_score": 75,
        }

    def test_404_for_today(self, client, db):
        today = date.today().isoformat()
        puzzle = Puzzle(
            puzzle_date=today,
            puzzle_type="word",
            puzzle_name="T",
            question="Q",
            answer="A",
        )
        db.add(puzzle)
        db.commit()
        resp = client.get(f"/api/archive/{puzzle.id}")
        assert resp.status_code == 404

    def test_404_unknown_id(self, client, db):
        resp = client.get("/api/archive/9999")
        assert resp.status_code == 404


class TestArchiveAttempt:
    def test_correct_answer(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        user, jwt = _make_user(db)

        resp = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "hello"},
            cookies={"session": jwt},
        )
        assert resp.status_code == 200
        assert resp.json()["correct"] is True
        assert resp.json()["score"] == 90

        attempt = db.query(Attempt).filter(Attempt.user_id == user.id).first()
        assert attempt.source == "archive"

    def test_wrong_answer_increments_guesses(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        user, jwt = _make_user(db)

        resp = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "nope"},
            cookies={"session": jwt},
        )
        assert resp.json()["correct"] is False
        assert resp.json()["incorrect_guesses"] == 1

    def test_guest_can_attempt(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        resp = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "hello"},
        )
        assert resp.status_code == 200
        assert resp.json()["correct"] is True
        assert resp.json()["score"] == 90
        assert resp.json()["explanation"] == "The clue asks for hello."

        event = db.query(PuzzleCompletionEvent).first()
        assert event is not None
        assert event.source == "archive"
        assert event.user_id is None
        assert event.guest_session_id is not None

        detail = client.get(f"/api/archive/{puzzle.id}").json()
        assert detail["solved"] is True
        assert detail["attempt"]["score"] == 90
        assert detail["answer"] == "hello"

        # Legacy guest completions still open the result without a recorded score.
        event.guest_score = None
        db.commit()
        legacy = client.get(f"/api/archive/{puzzle.id}").json()
        assert legacy["attempt"]["solved"] is True
        assert legacy["attempt"]["score"] is None
        assert legacy["answer"] == "hello"

        client.cookies.clear()
        other_guest = client.get(f"/api/archive/{puzzle.id}").json()
        assert "attempt" not in other_guest
        assert "answer" not in other_guest

    def test_guest_score_uses_client_tracked_penalties(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        resp = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={
                "puzzle_id": puzzle.id,
                "guess": "hello",
                "incorrect_guesses": 1,
                "hints_used": 1,
            },
        )
        assert resp.status_code == 200
        assert resp.json()["correct"] is True
        assert resp.json()["score"] == 75
        assert resp.json()["incorrect_guesses"] == 1

        event = db.query(PuzzleCompletionEvent).first()
        assert event.wrong_guess_count == 1

    def test_guest_wrong_answer(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        resp = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "wrong"},
        )
        assert resp.status_code == 200
        assert resp.json()["correct"] is False
        assert db.query(PuzzleCompletionEvent).count() == 0

    def test_auth_correct_response_logs_each_time(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        _, jwt = _make_user(db)
        cookies = {"session": jwt}

        first = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "hello"},
            cookies=cookies,
        )
        assert first.status_code == 200
        assert first.json()["correct"] is True

        second = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "hello"},
            cookies=cookies,
        )
        assert second.status_code == 200
        assert second.json()["correct"] is True

        events = db.query(PuzzleCompletionEvent).all()
        assert len(events) == 2
        assert all(e.source == "archive" for e in events)

    def test_give_up_records_zero_and_locks_attempt(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        resp = client.post(f"/api/archive/{puzzle.id}/give-up", cookies=cookies)

        assert resp.status_code == 200
        assert resp.json()["solved"] is False
        assert resp.json()["gave_up"] is True
        assert resp.json()["score"] == 0
        assert resp.json()["answer"] == "hello"

        attempt = db.query(Attempt).filter(Attempt.user_id == user.id).first()
        assert attempt.solved == 0
        assert attempt.gave_up == 1
        assert attempt.score == 0
        assert attempt.source == "archive"
        assert db.query(PuzzleCompletionEvent).count() == 1

        repeated = client.post(f"/api/archive/{puzzle.id}/give-up", cookies=cookies)
        assert repeated.json()["gave_up"] is True
        assert db.query(PuzzleCompletionEvent).count() == 1

        refreshed = client.get(f"/api/archive/{puzzle.id}", cookies=cookies).json()
        assert refreshed["attempt"]["solved"] is False
        assert refreshed["attempt"]["gave_up"] is True

        resubmit = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "wrong"},
            cookies=cookies,
        )
        assert resubmit.status_code == 200
        assert resubmit.json()["correct"] is False
        assert resubmit.json()["gave_up"] is True
        assert resubmit.json()["score"] == 0
        assert db.query(PuzzleCompletionEvent).count() == 1

    def test_guest_give_up_survives_refresh_and_is_idempotent(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")

        first = client.post(f"/api/archive/{puzzle.id}/give-up")
        second = client.post(f"/api/archive/{puzzle.id}/give-up")

        assert first.json()["gave_up"] is True
        assert second.json()["gave_up"] is True
        assert db.query(PuzzleCompletionEvent).count() == 1

        refreshed = client.get(f"/api/archive/{puzzle.id}").json()
        assert refreshed["attempt"]["solved"] is False
        assert refreshed["attempt"]["gave_up"] is True
        assert refreshed["answer"] == "hello"

        resubmit = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "hello"},
        )
        assert resubmit.json()["correct"] is False
        assert resubmit.json()["gave_up"] is True
        assert db.query(PuzzleCompletionEvent).count() == 1

    def test_guest_cannot_give_up_after_solving(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        solved = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "hello"},
        )

        give_up = client.post(f"/api/archive/{puzzle.id}/give-up")

        assert solved.json()["correct"] is True
        assert give_up.status_code == 409
        assert db.query(PuzzleCompletionEvent).count() == 1
        assert db.query(PuzzleCompletionEvent).one().gave_up == 0

    def test_archive_score_has_ten_point_deduction(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        user, jwt = _make_user(db)
        resp = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "hello"},
            cookies={"session": jwt},
        )
        assert resp.json()["correct"] is True
        assert resp.json()["score"] == 90

    def test_archive_hint_deducts_points(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        # Use hint
        client.post(f"/api/archive/{puzzle.id}/hint", cookies=cookies)

        resp = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "hello"},
            cookies=cookies,
        )
        assert resp.json()["correct"] is True
        assert resp.json()["score"] == 80

    def test_archive_multi_hint_deducts_each_hint(self, client, db):
        puzzle_date = (date.today() - timedelta(days=1)).isoformat()
        puzzle = Puzzle(
            puzzle_date=puzzle_date,
            puzzle_type="connections",
            puzzle_name="Connections",
            question=json.dumps(
                {
                    "words": ["a", "b", "c", "d"],
                    "categories": ["letters", "alphabet"],
                }
            ),
            answer="letters alphabet",
        )
        db.add(puzzle)
        db.commit()
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        first_hint = client.post(f"/api/archive/{puzzle.id}/hint", cookies=cookies)
        second_hint = client.post(f"/api/archive/{puzzle.id}/hint", cookies=cookies)

        assert first_hint.status_code == 200
        assert first_hint.json() == {"hint": "letters", "total_hints": 2}
        assert second_hint.status_code == 200
        assert second_hint.json() == {"hint": "alphabet", "total_hints": 2}

        resp = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "letters alphabet"},
            cookies=cookies,
        )
        assert resp.json()["correct"] is True
        assert resp.json()["score"] == 70

    def test_archive_score_bottoms_out_at_ten(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        for _ in range(20):
            client.post(
                f"/api/archive/{puzzle.id}/attempt",
                json={"puzzle_id": puzzle.id, "guess": "wrong"},
                cookies=cookies,
            )

        resp = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "hello"},
            cookies=cookies,
        )
        assert resp.json()["correct"] is True
        assert resp.json()["score"] == 10

    def test_guest_opened_at_sets_time_to_complete(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        opened_at = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()
        resp = client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "hello", "opened_at": opened_at},
        )
        assert resp.status_code == 200
        assert resp.json()["correct"] is True

        event = db.query(PuzzleCompletionEvent).first()
        assert event is not None
        assert event.time_to_complete_seconds is not None
        assert event.time_to_complete_seconds >= 290


class TestArchiveHint:
    def test_reveals_hint(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1)
        _, jwt = _make_user(db)

        resp = client.post(f"/api/archive/{puzzle.id}/hint", cookies={"session": jwt})
        assert resp.status_code == 200
        assert resp.json()["hint"] == "A hint"

    def test_guest_can_get_hint(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1)
        resp = client.post(f"/api/archive/{puzzle.id}/hint")
        assert resp.status_code == 200
        assert resp.json()["hint"] == "A hint"

    def test_404_no_hint(self, client, db):
        puzzle_date = (date.today() - timedelta(days=1)).isoformat()
        puzzle = Puzzle(
            puzzle_date=puzzle_date,
            puzzle_type="word",
            puzzle_name="T",
            question="Q",
            answer="A",
            hint=None,
        )
        db.add(puzzle)
        db.commit()
        _, jwt = _make_user(db)
        resp = client.post(f"/api/archive/{puzzle.id}/hint", cookies={"session": jwt})
        assert resp.status_code == 404

    def test_guest_hint_progresses_through_categories(self, client, db):
        puzzle = _make_connections_puzzle(db)
        first = client.post(
            f"/api/archive/{puzzle.id}/hint",
            json={"puzzle_id": puzzle.id, "hints_revealed": 0},
        )
        second = client.post(
            f"/api/archive/{puzzle.id}/hint",
            json={"puzzle_id": puzzle.id, "hints_revealed": 1},
        )
        assert first.json()["hint"] == "Snakes"
        assert second.json()["hint"] == "Languages"

    def test_guest_hint_exhausted_returns_404(self, client, db):
        puzzle = _make_connections_puzzle(db)
        resp = client.post(
            f"/api/archive/{puzzle.id}/hint",
            json={"puzzle_id": puzzle.id, "hints_revealed": 2},
        )
        assert resp.status_code == 404

    def test_guest_hint_without_body_defaults_to_first_category(self, client, db):
        puzzle = _make_connections_puzzle(db)
        resp = client.post(f"/api/archive/{puzzle.id}/hint")
        assert resp.status_code == 200
        assert resp.json()["hint"] == "Snakes"

    def test_archive_response_hint_used_is_a_count_not_a_bool(self, client, db):
        puzzle = _make_connections_puzzle(db)
        _, jwt = _make_user(db)
        cookies = {"session": jwt}
        client.post(f"/api/archive/{puzzle.id}/hint", cookies=cookies)
        client.post(f"/api/archive/{puzzle.id}/hint", cookies=cookies)
        resp = client.get(f"/api/archive/{puzzle.id}", cookies=cookies)
        assert resp.json()["attempt"]["hint_used"] == 2

    def test_archive_response_includes_revealed_hint(self, client, db):
        puzzle = _make_connections_puzzle(db)
        _, jwt = _make_user(db)
        cookies = {"session": jwt}
        client.post(f"/api/archive/{puzzle.id}/hint", cookies=cookies)
        resp = client.get(f"/api/archive/{puzzle.id}", cookies=cookies)
        assert resp.json()["revealed_hint"] == "Snakes"


class TestArchiveResult:
    def test_result_after_solving(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1, answer="hello")
        _, jwt = _make_user(db)
        cookies = {"session": jwt}

        client.post(
            f"/api/archive/{puzzle.id}/attempt",
            json={"puzzle_id": puzzle.id, "guess": "hello"},
            cookies=cookies,
        )
        resp = client.get(f"/api/archive/{puzzle.id}/result", cookies=cookies)
        assert resp.status_code == 200
        assert resp.json()["attempt"]["solved"] is True
        assert resp.json()["puzzle"]["explanation"] == "The clue asks for hello."

    def test_404_before_solving(self, client, db):
        puzzle = _make_puzzle(db, days_ago=1)
        _, jwt = _make_user(db)
        resp = client.get(f"/api/archive/{puzzle.id}/result", cookies={"session": jwt})
        assert resp.status_code == 404
