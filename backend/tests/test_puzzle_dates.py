from datetime import datetime, timedelta

import pytest

from app import puzzle as puzzle_logic
from app.auth import create_jwt
from app.models import Attempt, League, LeagueMember, Puzzle, User
from app.models import Session as UserSession

pytestmark = pytest.mark.api


@pytest.mark.parametrize(
    ("instant", "today"),
    [
        ("2026-07-05T23:30:00+00:00", "2026-07-06"),
        ("2026-07-05T22:30:00+00:00", "2026-07-05"),
        ("2026-01-05T00:30:00+00:00", "2026-01-05"),
    ],
)
def test_account_and_leagues_share_london_day_and_week(
    client, db, monkeypatch, instant, today
):
    fixed = datetime.fromisoformat(instant)

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return fixed.astimezone(tz) if tz else fixed.replace(tzinfo=None)

    monkeypatch.setattr(puzzle_logic, "datetime", Clock)
    assert puzzle_logic.get_puzzle_date() == today
    user = User(email="dates@example.com")
    db.add(user)
    db.flush()
    db.add(UserSession(user_id=user.id, token="dates", expires_at=datetime(2099, 1, 1)))
    league = League(name="Dates", invite_code="DATES1", creator_id=user.id)
    db.add(league)
    db.flush()
    db.add(LeagueMember(user_id=user.id, league_id=league.id))
    for days_ago, score in [(0, 80), (1, 70)]:
        day = (
            (datetime.fromisoformat(today) - timedelta(days=days_ago))
            .date()
            .isoformat()
        )
        puzzle = Puzzle(
            puzzle_date=day, puzzle_type="word", question="Question", answer="answer"
        )
        db.add(puzzle)
        db.flush()
        db.add(
            Attempt(
                user_id=user.id,
                puzzle_id=puzzle.id,
                solved=1,
                score=score,
                source="daily",
            )
        )
    db.commit()
    headers = {"Authorization": f"Bearer {create_jwt('dates')}"}
    stats = client.get("/api/account", headers=headers).json()["stats"]
    board = client.get(f"/api/leagues/{league.id}", headers=headers).json()
    expected_weekly = 80 if datetime.fromisoformat(today).weekday() == 0 else 150
    assert stats["today_score"] == board["leaderboard_today"][0]["score"] == 80
    assert (
        stats["weekly_total"]
        == board["leaderboard_weekly"][0]["score"]
        == expected_weekly
    )
    assert stats["streak"] == 2
    assert puzzle_logic.get_week_start(today) <= today


def test_account_streak_expires_on_london_day(client, db, monkeypatch):
    monkeypatch.setattr(puzzle_logic, "get_puzzle_date", lambda: "2026-07-06")
    from app.routers import account, puzzle

    monkeypatch.setattr(account, "get_puzzle_date", lambda: "2026-07-06")
    monkeypatch.setattr(puzzle, "get_puzzle_date", lambda: "2026-07-06")
    user = User(email="expired-streak@example.com")
    old = Puzzle(puzzle_date="2026-07-04", puzzle_type="word", question="Q", answer="A")
    db.add_all([user, old])
    db.flush()
    db.add(
        Attempt(user_id=user.id, puzzle_id=old.id, solved=1, score=80, source="daily")
    )
    db.commit()
    assert account._get_stats(user.id, db).streak == 0
    assert puzzle._get_streak(user.id, db) == 0
