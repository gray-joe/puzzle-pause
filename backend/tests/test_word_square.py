"""Tests for word square validation and answer checking."""

import json

import pytest

from app.puzzle_validation import validate_puzzle
from app.word_square import check_word_square_answer

pytestmark = pytest.mark.unit

# THAT / HERE / AREA / TEAM
ANSWER = "THATHEREAREATEAM"
CLUES = ["Not this", "Not there", "A region", "Players"]


def _question(**overrides) -> str:
    return json.dumps({"prompt": "Fill it", "size": 4, "clues": CLUES, **overrides})


def test_valid():
    validate_puzzle("word-square", _question(), ANSWER)


def test_answer_must_be_symmetric():
    with pytest.raises(ValueError, match="same words"):
        validate_puzzle("word-square", _question(), "THATHEREAREAMEAT")


def test_answer_words_must_be_valid():
    with pytest.raises(ValueError, match="invalid words: TEAQ"):
        validate_puzzle("word-square", _question(), "THATHEREAREATEAQ")


def test_answer_length_and_case():
    with pytest.raises(ValueError, match="16 letters"):
        validate_puzzle("word-square", _question(), ANSWER[:-1])
    with pytest.raises(ValueError, match="16 letters"):
        validate_puzzle("word-square", _question(), ANSWER.lower())


def test_clue_count_must_match_size():
    with pytest.raises(ValueError, match="4 non-empty clues"):
        validate_puzzle("word-square", _question(clues=CLUES[:3]), ANSWER)


def test_size_range():
    with pytest.raises(ValueError, match="3–6"):
        validate_puzzle("word-square", _question(size=2), "ABAB")


def test_guess_accepts_any_valid_square():
    assert check_word_square_answer(_question(), "THATHEREAREATEAR")  # TEAR, not TEAM
    assert check_word_square_answer(_question(), ANSWER.lower())


def test_guess_with_invalid_word_or_asymmetry_rejected():
    assert not check_word_square_answer(_question(), "THATHEREAREATEAQ")
    assert not check_word_square_answer(_question(), "THATHEREAREAMEAT")
    assert not check_word_square_answer(_question(), "THAT")
    assert not check_word_square_answer("not json", ANSWER)
