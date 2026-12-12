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
        user_id=user.id,
        token=token,
        expires_at=datetime(2099, 1, 1),
    )
    db.add(session)
    db.commit()
    jwt = create_jwt(token)
    return user, jwt


def _make_puzzle(db, puzzle_date=None, answer="hello", explanation=None):
    if puzzle_date is None:
        puzzle_date = date.today().isoformat()
    puzzle = Puzzle(
        puzzle_date=puzzle_date,
        puzzle_type="word",
        puzzle_name="Test Puzzle",
        question="What is the word?",
        answer=answer,
        hint="A greeting",
        explanation=explanation,
    )
    db.add(puzzle)
    db.commit()
    db.refresh(puzzle)
    return puzzle


def _make_clue_reveal_puzzle(db, puzzle_date=None):
    if puzzle_date is None:
        puzzle_date = date.today().isoformat()
    question = '{"prompt":"Who am I?","clues":["Born in 1564","Wrote Hamlet","Wrote Romeo and Juliet"]}'
    puzzle = Puzzle(
        puzzle_date=puzzle_date,
        puzzle_type="clue-reveal",
        puzzle_name="Test Clue Reveal",
        question=question,
        answer="Shakespeare",
    )
    db.add(puzzle)
    db.commit()
    db.refresh(puzzle)
    return puzzle


def _make_connections_puzzle(db, puzzle_date=None, hint=None):
    if puzzle_date is None:
        puzzle_date = date.today().isoformat()
    question = '{"prompt":"Group these:","items":["Cobra","Mamba","Java","Ruby"],"categories":["Snakes","Languages"]}'
    puzzle = Puzzle(
        puzzle_date=puzzle_date,
        puzzle_type="connections",
        puzzle_name="Test Connections",
        question=question,
        answer="0,1|2,3",
        hint=hint,
    )
    db.add(puzzle)
    db.commit()
    db.refresh(puzzle)
    return puzzle


@pytest.mark.parametrize("signed_in", [False, True])
def test_today_hides_unpurchased_hint(client, db, signed_in):
    puzzle = _make_puzzle(db)
    cookies = {}
    if signed_in:
        _, token = _make_user(db)
        cookies = {"session": token}
    response = client.get("/api/puzzle/today", cookies=cookies)
    assert response.json()["hint"] is None
    assert response.json()["has_hint"] is True
    assert puzzle.hint not in response.text
    revealed = client.post(
        "/api/puzzle/hint", json={"puzzle_id": puzzle.id}, cookies=cookies
    )
    assert revealed.json()["hint"] == puzzle.hint
    if signed_in:
        restored = client.get("/api/puzzle/today", cookies=cookies)
        assert restored.json()["revealed_hint"] == puzzle.hint
        assert restored.json()["attempt"]["hint_used"] == 1


class TestConnections:
    def test_categories_stripped_from_question(self, client, db):
        _make_connections_puzzle(db)
        resp = client.get("/api/puzzle/today")
        assert resp.status_code == 200
        import json

        question = json.loads(resp.json()["question"])
        assert "categories" not in question
        assert "items" in question

    def test_has_hint_true_without_text_hint(self, client, db):
        _make_connections_puzzle(db, hint=None)
        resp = client.get("/api/puzzle/today")
        assert resp.json()["has_hint"] is True

    def test_first_hint_returns_first_category(self, client, db):
        _make_connections_puzzle(db)
        resp = client.post("/api/puzzle/hint", json={"puzzle_id": 1})
        assert resp.status_code == 200
        assert resp.json()["hint"] == "Snakes"
        assert resp.json()["total_hints"] == 2

    def test_second_hint_returns_second_category(self, client, db):
        _make_connections_puzzle(db)
        user, jwt = _make_user(db)
        cookies = {"session": jwt}
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        resp = client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        assert resp.status_code == 200
        assert resp.json()["hint"] == "Languages"

    def test_hint_exhausted_returns_404(self, client, db):
        _make_connections_puzzle(db)
        user, jwt = _make_user(db)
        cookies = {"session": jwt}
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        resp = client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        assert resp.status_code == 404

    def test_each_hint_increments_count(self, client, db):
        _make_connections_puzzle(db, hint=None)
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)

        # Solve and check score deducted 2 × 10 = 20
        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "0,1|2,3"},
            cookies=cookies,
        )
        assert resp.json()["correct"] is True
        assert resp.json()["score"] <= 80  # base 100 − 20 hints

    def test_guest_hint_progresses_through_categories(self, client, db):
        _make_connections_puzzle(db)
        first = client.post(
            "/api/puzzle/hint", json={"puzzle_id": 1, "hints_revealed": 0}
        )
        second = client.post(
            "/api/puzzle/hint", json={"puzzle_id": 1, "hints_revealed": 1}
        )
        assert first.json()["hint"] == "Snakes"
        assert second.json()["hint"] == "Languages"

    def test_guest_hint_exhausted_returns_404(self, client, db):
        _make_connections_puzzle(db)
        resp = client.post(
            "/api/puzzle/hint", json={"puzzle_id": 1, "hints_revealed": 2}
        )
        assert resp.status_code == 404

    def test_today_response_hint_used_is_a_count_not_a_bool(self, client, db):
        _make_connections_puzzle(db)
        user, jwt = _make_user(db)
        cookies = {"session": jwt}
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        resp = client.get("/api/puzzle/today", cookies=cookies)
        assert resp.json()["attempt"]["hint_used"] == 2

    def test_solve_returns_full_question_with_categories(self, client, db):
        _make_connections_puzzle(db)
        resp = client.post(
            "/api/puzzle/attempt", json={"puzzle_id": 1, "guess": "0,1|2,3"}
        )
        assert resp.status_code == 200
        assert resp.json()["correct"] is True
        import json

        question = json.loads(resp.json()["question"])
        assert "categories" in question
        assert question["categories"] == ["Snakes", "Languages"]

    def test_auth_solve_returns_full_question(self, client, db):
        _make_connections_puzzle(db)
        user, jwt = _make_user(db)
        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "0,1|2,3"},
            cookies={"session": jwt},
        )
        assert resp.json()["correct"] is True
        import json

        question = json.loads(resp.json()["question"])
        assert "categories" in question


class TestTodayPuzzle:
    def test_returns_today_puzzle(self, client, db):
        _make_puzzle(db, explanation="The greeting is hello.")
        resp = client.get("/api/puzzle/today")
        assert resp.status_code == 200
        data = resp.json()
        assert data["puzzle_date"] == date.today().isoformat()
        assert "answer" not in data
        assert data.get("explanation") is None

    def test_no_puzzle_returns_404(self, client, db):
        resp = client.get("/api/puzzle/today")
        assert resp.status_code == 404

    def test_returns_completion_percentage_and_average_time(self, client, db):
        puzzle = _make_puzzle(db)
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
                    completed_at=opened_at + timedelta(seconds=120),
                    score=80,
                ),
                Attempt(
                    user_id=unsolved_user.id,
                    puzzle_id=puzzle.id,
                    solved=0,
                    opened_at=opened_at,
                ),
                PuzzleCompletionEvent(
                    puzzle_id=puzzle.id,
                    guest_session_id="guest-1",
                    completed_at=opened_at + timedelta(seconds=60),
                    source="daily",
                    time_to_complete_seconds=60,
                ),
            ]
        )
        db.commit()

        resp = client.get("/api/puzzle/today")

        assert resp.status_code == 200
        assert resp.json()["completion_stats"] == {
            "completed_users": 2,
            "completion_percentage": 67,
            "average_seconds": 90,
            "average_score": 80,
        }

    def test_score_backfill_skips_give_ups(self, db, monkeypatch):
        from app import main

        puzzle = _make_puzzle(
            db,
            puzzle_date=(date.today() - timedelta(days=1)).isoformat(),
        )
        user, _ = _make_user(db)
        attempt = Attempt(
            user_id=user.id,
            puzzle_id=puzzle.id,
            solved=1,
            gave_up=1,
            score=0,
            source="daily",
        )
        db.add(attempt)
        db.commit()

        monkeypatch.setattr(main, "engine", db.get_bind())
        main._backfill_archive_attempt_scores()
        db.refresh(attempt)

        assert attempt.score == 0
        assert attempt.source == "daily"


class TestEnsureAttemptRace:
    def test_recovers_when_a_concurrent_request_wins_the_insert(self, db, monkeypatch):
        """Regression test for a Sentry IntegrityError: two concurrent requests
        (e.g. duplicate requests from the client) can both find no existing
        attempt and then both try to insert one, tripping the
        (user_id, puzzle_id) unique constraint."""
        from sqlalchemy.exc import IntegrityError

        from app.routers.puzzle import _ensure_attempt
        from tests.conftest import TestingSessionLocal

        user, _ = _make_user(db)
        puzzle = _make_puzzle(db)
        real_commit = db.commit

        def commit_after_concurrent_insert():
            other_db = TestingSessionLocal()
            other_db.add(
                Attempt(
                    user_id=user.id,
                    puzzle_id=puzzle.id,
                    opened_at=datetime.now(timezone.utc),
                )
            )
            other_db.commit()
            other_db.close()
            monkeypatch.setattr(db, "commit", real_commit)
            raise IntegrityError(
                "INSERT INTO attempts ...", {}, Exception("UNIQUE constraint failed")
            )

        monkeypatch.setattr(db, "commit", commit_after_concurrent_insert)

        attempt = _ensure_attempt(user.id, puzzle.id, db)

        assert attempt is not None
        assert attempt.user_id == user.id
        assert attempt.puzzle_id == puzzle.id
        assert db.query(Attempt).filter(Attempt.puzzle_id == puzzle.id).count() == 1


class TestCalendarPuzzles:
    def test_returns_puzzles_in_date_range(self, client, db):
        yesterday = (date.today() - timedelta(days=1)).isoformat()
        today = date.today().isoformat()
        _make_puzzle(db, puzzle_date=yesterday)
        _make_puzzle(db, puzzle_date=today, answer="today")

        resp = client.get(
            "/api/puzzle/calendar",
            params={"start": yesterday, "end": today},
        )

        assert resp.status_code == 200
        assert [p["puzzle_date"] for p in resp.json()] == [yesterday, today]

    def test_excludes_future_puzzles(self, client, db):
        today = date.today().isoformat()
        tomorrow = (date.today() + timedelta(days=1)).isoformat()
        _make_puzzle(db, puzzle_date=today)
        _make_puzzle(db, puzzle_date=tomorrow, answer="tomorrow")

        resp = client.get(
            "/api/puzzle/calendar",
            params={"start": today, "end": tomorrow},
        )

        assert resp.status_code == 200
        assert [p["puzzle_date"] for p in resp.json()] == [today]

    def test_invalid_date_returns_400(self, client):
        resp = client.get(
            "/api/puzzle/calendar",
            params={"start": "not-a-date", "end": date.today().isoformat()},
        )

        assert resp.status_code == 400


class TestAttempt:
    def test_correct_answer(self, client, db):
        _make_puzzle(db, answer="hello")
        user, jwt = _make_user(db)

        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "hello"},
            cookies={"session": jwt},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["correct"] is True
        assert data["score"] is not None
        assert data["score"] >= 10

    def test_wrong_answer(self, client, db):
        _make_puzzle(db, answer="hello")
        user, jwt = _make_user(db)

        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "wrong"},
            cookies={"session": jwt},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["correct"] is False
        assert data["incorrect_guesses"] == 1

    def test_countdown_checks_expression_with_equivalent_target(self, client, db):
        puzzle = Puzzle(
            puzzle_date=date.today().isoformat(),
            puzzle_type="countdown",
            puzzle_name="Countdown",
            question='{"prompt":"Reach it","target":306,"numbers":[300,6],"operators":["+"]}',
            answer="306.0",
        )
        db.add(puzzle)
        db.commit()

        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": puzzle.id, "guess": '["300", "+", "6"]'},
        )

        assert resp.status_code == 200
        assert resp.json()["correct"] is True

    def test_chess_accepts_mating_move(self, client, db):
        puzzle = Puzzle(
            puzzle_date=date.today().isoformat(),
            puzzle_type="chess",
            puzzle_name="Chess Mate",
            question='{"fen":"r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"}',
            answer="Qxf7#",
        )
        db.add(puzzle)
        db.commit()

        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": puzzle.id, "guess": "Qxf7"},
        )

        assert resp.status_code == 200
        assert resp.json()["correct"] is True

    def test_chess_rejects_non_mating_move(self, client, db):
        puzzle = Puzzle(
            puzzle_date=date.today().isoformat(),
            puzzle_type="chess",
            puzzle_name="Chess Mate",
            question='{"fen":"r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4"}',
            answer="Qxf7#",
        )
        db.add(puzzle)
        db.commit()

        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": puzzle.id, "guess": "Nf3"},
        )

        assert resp.status_code == 200
        assert resp.json()["correct"] is False

    def test_word_ladder_v2_accepts_valid_path(self, client, db):
        puzzle = Puzzle(
            puzzle_date=date.today().isoformat(),
            puzzle_type="word-ladder-v2",
            puzzle_name="Cold to Warm",
            question="cold, warm",
            answer="cord, card, ward",
        )
        db.add(puzzle)
        db.commit()

        wrong = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": puzzle.id, "guess": "core"},
        )
        assert wrong.status_code == 200
        assert wrong.json()["correct"] is False

        correct = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": puzzle.id, "guess": "cord, card, ward"},
        )
        assert correct.status_code == 200
        assert correct.json()["correct"] is True
        assert correct.json()["length_penalty_applied"] is False

    def test_word_ladder_v2_applies_length_penalty_for_longer_valid_path(
        self, client, db
    ):
        puzzle = Puzzle(
            puzzle_date=date.today().isoformat(),
            puzzle_type="word-ladder-v2",
            puzzle_name="Cold to Warm",
            question="cold, warm",
            answer="cord, card, ward",
        )
        db.add(puzzle)
        db.commit()

        shortest = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": puzzle.id, "guess": "cord, card, ward"},
        )
        assert shortest.json()["length_penalty_applied"] is False

        db.delete(puzzle)
        db.commit()
        puzzle = Puzzle(
            puzzle_date=date.today().isoformat(),
            puzzle_type="word-ladder-v2",
            puzzle_name="Cold to Warm",
            question="cold, warm",
            answer="cord, card, ward",
        )
        db.add(puzzle)
        db.commit()

        longer = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": puzzle.id, "guess": "cord, curd, card, ward, wart"},
        )
        assert longer.status_code == 200
        assert longer.json()["correct"] is True
        assert longer.json()["length_penalty_applied"] is True
        assert longer.json()["score"] < shortest.json()["score"]

    def test_guest_can_attempt(self, client, db):
        _make_puzzle(db, answer="hello", explanation="The clue asks for a greeting.")
        resp = client.post(
            "/api/puzzle/attempt", json={"puzzle_id": 1, "guess": "hello"}
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["correct"] is True
        assert data["score"] is not None
        assert data["explanation"] == "The clue asks for a greeting."

        events = db.query(PuzzleCompletionEvent).all()
        assert len(events) == 1
        assert events[0].source == "daily"
        assert events[0].user_id is None
        assert events[0].guest_session_id is not None

        refreshed = client.get("/api/puzzle/today").json()
        assert refreshed["attempt"]["solved"] is True
        assert refreshed["attempt"]["score"] == data["score"]
        assert refreshed["answer"] == "hello"
        assert refreshed["explanation"] == "The clue asks for a greeting."

        retry = client.post(
            "/api/puzzle/attempt", json={"puzzle_id": 1, "guess": "hello"}
        ).json()
        assert retry["score"] == data["score"]
        assert db.query(PuzzleCompletionEvent).count() == 1

        _, jwt = _make_user(db)
        signed_in = client.get("/api/puzzle/today", cookies={"session": jwt}).json()
        assert signed_in["attempt"]["solved"] is False
        assert "answer" not in signed_in

    def test_guest_wrong_answer_creates_no_completion_event(self, client, db):
        _make_puzzle(db, answer="hello")
        resp = client.post(
            "/api/puzzle/attempt", json={"puzzle_id": 1, "guess": "wrong"}
        )
        assert resp.status_code == 200
        assert resp.json()["correct"] is False
        assert db.query(PuzzleCompletionEvent).count() == 0

    def test_guest_score_uses_opened_at(self, client, db):
        _make_puzzle(db, answer="hello")
        opened_at = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "hello", "opened_at": opened_at},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["correct"] is True
        assert data["score"] <= 75  # 2 hours → base 75

        event = db.query(PuzzleCompletionEvent).first()
        assert event is not None
        assert event.time_to_complete_seconds is not None
        assert event.time_to_complete_seconds >= 7190

    def test_guest_wrong_answer(self, client, db):
        _make_puzzle(db, answer="hello")
        resp = client.post(
            "/api/puzzle/attempt", json={"puzzle_id": 1, "guess": "wrong"}
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["correct"] is False

    def test_already_solved_returns_same_score(self, client, db):
        _make_puzzle(db, answer="hello")
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "hello"},
            cookies=cookies,
        )
        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "hello"},
            cookies=cookies,
        )
        assert resp.status_code == 200
        assert resp.json()["correct"] is True

    def test_auth_correct_response_logs_each_time(self, client, db):
        _make_puzzle(db, answer="hello")
        _, jwt = _make_user(db)
        cookies = {"session": jwt}

        first = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "hello"},
            cookies=cookies,
        )
        assert first.status_code == 200
        assert first.json()["correct"] is True

        second = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "hello"},
            cookies=cookies,
        )
        assert second.status_code == 200
        assert second.json()["correct"] is True

        events = db.query(PuzzleCompletionEvent).all()
        assert len(events) == 2
        assert all(e.source == "daily" for e in events)
        assert all(e.user_id is not None for e in events)

    def test_give_up_records_zero_and_locks_attempt(self, client, db):
        _make_puzzle(db, answer="hello")
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        resp = client.post(
            "/api/puzzle/give-up", json={"puzzle_id": 1}, cookies=cookies
        )

        assert resp.status_code == 200
        data = resp.json()
        assert data["solved"] is False
        assert data["gave_up"] is True
        assert data["score"] == 0
        assert data["answer"] == "hello"

        attempt = db.query(Attempt).filter(Attempt.user_id == user.id).first()
        assert attempt.solved == 0
        assert attempt.gave_up == 1
        assert attempt.score == 0
        assert db.query(PuzzleCompletionEvent).count() == 1

        repeated = client.post(
            "/api/puzzle/give-up", json={"puzzle_id": 1}, cookies=cookies
        )
        assert repeated.json()["gave_up"] is True
        assert db.query(PuzzleCompletionEvent).count() == 1

        refreshed = client.get("/api/puzzle/today", cookies=cookies).json()
        assert refreshed["attempt"]["solved"] is False
        assert refreshed["attempt"]["gave_up"] is True

        resubmit = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "wrong"},
            cookies=cookies,
        )
        assert resubmit.status_code == 200
        assert resubmit.json()["correct"] is False
        assert resubmit.json()["solved"] is False
        assert resubmit.json()["gave_up"] is True
        assert resubmit.json()["score"] == 0
        assert db.query(PuzzleCompletionEvent).count() == 1

        db.refresh(attempt)
        assert attempt.score == 0

        account = client.get("/api/account", cookies=cookies).json()["stats"]
        assert account["puzzles_solved"] == 0
        assert account["streak"] == 0

    def test_guest_give_up_survives_refresh_and_is_idempotent(self, client, db):
        _make_puzzle(db, answer="hello")

        first = client.post("/api/puzzle/give-up", json={"puzzle_id": 1})
        second = client.post("/api/puzzle/give-up", json={"puzzle_id": 1})

        assert first.json()["gave_up"] is True
        assert second.json()["gave_up"] is True
        assert db.query(PuzzleCompletionEvent).count() == 1
        assert db.query(PuzzleCompletionEvent).one().gave_up == 1

        refreshed = client.get("/api/puzzle/today").json()
        assert refreshed["attempt"]["solved"] is False
        assert refreshed["attempt"]["gave_up"] is True
        assert refreshed["answer"] == "hello"

        resubmit = client.post(
            "/api/puzzle/attempt", json={"puzzle_id": 1, "guess": "hello"}
        )
        assert resubmit.json()["correct"] is False
        assert resubmit.json()["gave_up"] is True
        assert db.query(PuzzleCompletionEvent).count() == 1

    def test_guest_cannot_give_up_after_solving(self, client, db):
        _make_puzzle(db, answer="hello")
        solved = client.post(
            "/api/puzzle/attempt", json={"puzzle_id": 1, "guess": "hello"}
        )

        give_up = client.post("/api/puzzle/give-up", json={"puzzle_id": 1})

        assert solved.json()["correct"] is True
        assert give_up.status_code == 409
        assert db.query(PuzzleCompletionEvent).count() == 1
        assert db.query(PuzzleCompletionEvent).one().gave_up == 0


class TestHint:
    def test_reveals_hint(self, client, db):
        _make_puzzle(db, answer="hello")
        user, jwt = _make_user(db)

        resp = client.post(
            "/api/puzzle/hint",
            json={"puzzle_id": 1},
            cookies={"session": jwt},
        )
        assert resp.status_code == 200
        assert resp.json()["hint"] == "A greeting"

    def test_guest_can_get_hint(self, client, db):
        _make_puzzle(db)
        resp = client.post("/api/puzzle/hint", json={"puzzle_id": 1})
        assert resp.status_code == 200
        assert resp.json()["hint"] == "A greeting"

    def test_hint_reduces_score(self, client, db):
        _make_puzzle(db, answer="hello")
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        # Use hint first
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)

        # Then solve
        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "hello"},
            cookies=cookies,
        )
        assert resp.json()["correct"] is True
        # Base score 100 minus 10 for hint = 90
        assert resp.json()["score"] <= 90

    def test_multiple_wrong_guesses_reduce_score(self, client, db):
        _make_puzzle(db, answer="hello")
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        # Make 3 wrong guesses (-5 each = -15)
        for _ in range(3):
            client.post(
                "/api/puzzle/attempt",
                json={"puzzle_id": 1, "guess": "wrong"},
                cookies=cookies,
            )

        # Now solve
        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "hello"},
            cookies=cookies,
        )
        assert resp.json()["correct"] is True
        # Base score 100 minus 15 for guesses = 85
        assert resp.json()["score"] <= 85


class TestResult:
    def test_result_after_solving(self, client, db):
        _make_puzzle(db, answer="hello", explanation="The clue asks for a greeting.")
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "hello"},
            cookies=cookies,
        )
        resp = client.get("/api/puzzle/result", cookies=cookies)
        assert resp.status_code == 200
        data = resp.json()
        assert data["attempt"]["solved"] is True
        assert data["puzzle"]["explanation"] == "The clue asks for a greeting."

    def test_result_not_solved(self, client, db):
        _make_puzzle(db)
        user, jwt = _make_user(db)
        resp = client.get("/api/puzzle/result", cookies={"session": jwt})
        assert resp.status_code == 404

    def test_result_includes_opened_at(self, client, db):
        _make_puzzle(db, answer="hello")
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        client.get("/api/puzzle/today", cookies=cookies)
        client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "hello"},
            cookies=cookies,
        )
        resp = client.get("/api/puzzle/result", cookies=cookies)
        assert resp.status_code == 200
        assert resp.json()["attempt"]["opened_at"] is not None


class TestClueReveal:
    def test_additional_clues_stripped_from_question(self, client, db):
        _make_clue_reveal_puzzle(db)
        resp = client.get("/api/puzzle/today")
        assert resp.status_code == 200
        import json

        question = json.loads(resp.json()["question"])
        assert len(question["clues"]) == 1
        assert question["clues"][0] == "Born in 1564"

    def test_prompt_not_stripped(self, client, db):
        _make_clue_reveal_puzzle(db)
        resp = client.get("/api/puzzle/today")
        import json

        question = json.loads(resp.json()["question"])
        assert question["prompt"] == "Who am I?"

    def test_has_hint_true(self, client, db):
        _make_clue_reveal_puzzle(db)
        resp = client.get("/api/puzzle/today")
        assert resp.json()["has_hint"] is True

    def test_first_hint_returns_first_extra_clue(self, client, db):
        _make_clue_reveal_puzzle(db)
        resp = client.post("/api/puzzle/hint", json={"puzzle_id": 1})
        assert resp.status_code == 200
        assert resp.json()["hint"] == "Wrote Hamlet"
        assert resp.json()["total_hints"] == 2

    def test_second_hint_returns_second_extra_clue(self, client, db):
        _make_clue_reveal_puzzle(db)
        user, jwt = _make_user(db)
        cookies = {"session": jwt}
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        resp = client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        assert resp.status_code == 200
        assert resp.json()["hint"] == "Wrote Romeo and Juliet"

    def test_clue_hint_exhausted_returns_404(self, client, db):
        _make_clue_reveal_puzzle(db)
        user, jwt = _make_user(db)
        cookies = {"session": jwt}
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        resp = client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        assert resp.status_code == 404

    def test_revealed_hint_included_in_today_response(self, client, db):
        _make_clue_reveal_puzzle(db)
        user, jwt = _make_user(db)
        cookies = {"session": jwt}
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        resp = client.get("/api/puzzle/today", cookies=cookies)
        assert resp.json()["revealed_hint"] == "Wrote Hamlet"

    def test_each_hint_increments_hint_used(self, client, db):
        _make_clue_reveal_puzzle(db)
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)
        client.post("/api/puzzle/hint", json={"puzzle_id": 1}, cookies=cookies)

        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "Shakespeare"},
            cookies=cookies,
        )
        assert resp.json()["correct"] is True
        assert resp.json()["score"] <= 80  # base 100 − 2 × 10 hints

    def test_correct_answer_accepted(self, client, db):
        _make_clue_reveal_puzzle(db)
        resp = client.post(
            "/api/puzzle/attempt", json={"puzzle_id": 1, "guess": "Shakespeare"}
        )
        assert resp.status_code == 200
        assert resp.json()["correct"] is True

    def test_solve_reveals_full_question_with_all_clues(self, client, db):
        _make_clue_reveal_puzzle(db)
        resp = client.post(
            "/api/puzzle/attempt", json={"puzzle_id": 1, "guess": "Shakespeare"}
        )
        assert resp.json()["correct"] is True
        import json

        question = json.loads(resp.json()["question"])
        assert len(question["clues"]) == 3

    def test_wrong_answer_increments_incorrect_guesses(self, client, db):
        _make_clue_reveal_puzzle(db)
        user, jwt = _make_user(db)
        cookies = {"session": jwt}

        resp = client.post(
            "/api/puzzle/attempt",
            json={"puzzle_id": 1, "guess": "Marlowe"},
            cookies=cookies,
        )
        assert resp.json()["correct"] is False
        assert resp.json()["incorrect_guesses"] == 1
