"""Generator tests use a small controlled vocabulary, plus a real-word smoke test."""

import pytest

from app import word_square_generator as generator
from app.word_square import invalid_square_reason

pytestmark = pytest.mark.unit


@pytest.fixture
def vocabulary(monkeypatch):
    words = ["BALL", "AREA", "LEAD", "LADY", "THAT", "HERE", "TEAM", "TEAR"]
    index = {}
    for word in words:
        for length in range(5):
            index.setdefault(word[:length], []).append(word)
    monkeypatch.setattr(
        generator, "_vocabulary", lambda size: (index, dict.fromkeys(words, 4.0))
    )


def test_generates_valid_distinct_candidates(vocabulary):
    result = generator.generate_word_squares(4)
    assert result["candidates"]
    assert len({rows[0] for rows in result["candidates"]}) == len(result["candidates"])
    assert len({tuple(rows) for rows in result["candidates"]}) == len(
        result["candidates"]
    )
    for rows in result["candidates"]:
        assert len(rows) == len(set(rows)) == 4
        assert invalid_square_reason(4, "".join(rows)) is None


def test_starting_word_and_partial_rows(vocabulary):
    result = generator.generate_word_squares(4, "ball", ["", "ar", "", "lady"])
    assert result["candidates"] == [["BALL", "AREA", "LEAD", "LADY"]]
    assert not result["truncated"]


def test_fixed_words_can_be_outside_generator_vocabulary(vocabulary):
    result = generator.generate_word_squares(4, rows=["THAT", "HERE", "AREA", "TEAL"])
    assert result["candidates"] == [["THAT", "HERE", "AREA", "TEAL"]]


def test_impossible_constraints(vocabulary):
    assert generator.generate_word_squares(4, rows=["BALL", "HERE"]) == {
        "candidates": [],
        "truncated": False,
    }


def test_search_is_bounded(vocabulary):
    assert generator.generate_word_squares(4, max_visits=0) == {
        "candidates": [],
        "truncated": True,
    }
    assert generator.generate_word_squares(4, timeout=0)["truncated"]


def test_limit(vocabulary):
    assert len(generator.generate_word_squares(4, limit=1)["candidates"]) == 1


@pytest.mark.parametrize(
    "kwargs",
    [
        {"size": 2},
        {"size": 7},
        {"size": 4, "limit": 11},
        {"size": 4, "starting_word": "cat"},
        {"size": 4, "starting_word": "QZXQ"},
        {"size": 4, "rows": ["A#"]},
        {"size": 4, "rows": [""] * 5},
        {"size": 4, "starting_word": "BALL", "rows": ["T"]},
    ],
)
def test_invalid_inputs(kwargs):
    with pytest.raises(ValueError):
        generator.generate_word_squares(**kwargs)


@pytest.mark.parametrize("size", [3, 4, 5, 6])
def test_real_vocabulary(size):
    result = generator.generate_word_squares(size, limit=1)
    assert result["candidates"]
    assert invalid_square_reason(size, "".join(result["candidates"][0])) is None
