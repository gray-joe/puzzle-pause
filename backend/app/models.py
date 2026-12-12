from datetime import datetime, timezone

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    display_name: Mapped[str | None] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )

    sessions: Mapped[list["Session"]] = relationship(back_populates="user")
    attempts: Mapped[list["Attempt"]] = relationship(back_populates="user")
    completion_events: Mapped[list["PuzzleCompletionEvent"]] = relationship(
        back_populates="user"
    )


class AuthToken(Base):
    __tablename__ = "auth_tokens"
    __table_args__ = (
        Index("ix_auth_tokens_email_used_expires", "email", "used", "expires_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("users.id"))
    email: Mapped[str] = mapped_column(String, nullable=False)
    token: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    short_code: Mapped[str | None] = mapped_column(String)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    used: Mapped[int] = mapped_column(Integer, default=0)
    attempts: Mapped[int] = mapped_column(Integer, default=0)


class Session(Base):
    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False
    )
    token: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

    user: Mapped["User"] = relationship(back_populates="sessions")


class Puzzle(Base):
    __tablename__ = "puzzles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    puzzle_date: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    puzzle_type: Mapped[str] = mapped_column(String, nullable=False)
    puzzle_name: Mapped[str] = mapped_column(String, nullable=False, default="")
    question: Mapped[str] = mapped_column(Text, nullable=False)
    answer: Mapped[str] = mapped_column(Text, nullable=False)
    hint: Mapped[str | None] = mapped_column(Text)
    explanation: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )

    progress: Mapped[list["PuzzleProgress"]] = relationship(
        cascade="all, delete-orphan"
    )
    attempts: Mapped[list["Attempt"]] = relationship(
        back_populates="puzzle", cascade="all, delete-orphan"
    )
    completion_events: Mapped[list["PuzzleCompletionEvent"]] = relationship(
        back_populates="puzzle", cascade="all, delete-orphan"
    )


class Attempt(Base):
    __tablename__ = "attempts"
    __table_args__ = (
        UniqueConstraint("user_id", "puzzle_id"),
        Index("ix_attempts_user_solved", "user_id", "solved"),
        Index("ix_attempts_puzzle_id", "puzzle_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False
    )
    puzzle_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("puzzles.id"), nullable=False
    )
    opened_at: Mapped[datetime | None] = mapped_column(DateTime)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    incorrect_guesses: Mapped[int] = mapped_column(Integer, default=0)
    hint_used: Mapped[int] = mapped_column(Integer, default=0)
    score: Mapped[int | None] = mapped_column(Integer)
    solved: Mapped[int] = mapped_column(Integer, default=0)
    gave_up: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    source: Mapped[str] = mapped_column(String, default="daily", nullable=False)

    user: Mapped["User"] = relationship(back_populates="attempts")
    puzzle: Mapped["Puzzle"] = relationship(back_populates="attempts")


class PuzzleProgress(Base):
    """Versioned drafts, separate from authoritative scoring/attempt data."""

    __tablename__ = "puzzle_progress"
    __table_args__ = (UniqueConstraint("user_id", "puzzle_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    puzzle_id: Mapped[int] = mapped_column(ForeignKey("puzzles.id"), nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    entries: Mapped[str | None] = mapped_column(Text)


class PuzzleCompletionEvent(Base):
    __tablename__ = "puzzle_completion_events"
    __table_args__ = (
        Index("ix_completion_events_completed_at", "completed_at"),
        Index("ix_completion_events_source_completed", "source", "completed_at"),
        Index("ix_completion_events_puzzle_completed", "puzzle_id", "completed_at"),
        Index("ix_completion_events_user_completed", "user_id", "completed_at"),
        Index(
            "ix_completion_events_guest_session_completed",
            "guest_session_id",
            "completed_at",
        ),
        Index(
            "ux_completion_events_guest_give_up",
            "puzzle_id",
            "guest_session_id",
            unique=True,
            sqlite_where=text("gave_up = 1 AND guest_session_id IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    puzzle_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("puzzles.id"), nullable=False
    )
    user_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("users.id"))
    guest_session_id: Mapped[str | None] = mapped_column(String)
    completed_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc), nullable=False
    )
    source: Mapped[str] = mapped_column(String, nullable=False)
    gave_up: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    wrong_guess_count: Mapped[int | None] = mapped_column(Integer)
    time_to_complete_seconds: Mapped[int | None] = mapped_column(Integer)
    guest_score: Mapped[int | None] = mapped_column(Integer)

    user: Mapped["User | None"] = relationship(back_populates="completion_events")
    puzzle: Mapped["Puzzle"] = relationship(back_populates="completion_events")


class League(Base):
    __tablename__ = "leagues"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    invite_code: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    creator_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )

    members: Mapped[list["LeagueMember"]] = relationship(
        back_populates="league", cascade="all, delete-orphan"
    )


class LeagueMember(Base):
    __tablename__ = "league_members"
    __table_args__ = (
        UniqueConstraint("league_id", "user_id"),
        Index("ix_league_members_user_id", "user_id"),
        Index("ix_league_members_league_id", "league_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    league_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("leagues.id"), nullable=False
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id"), nullable=False
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )

    league: Mapped["League"] = relationship(back_populates="members")
