"""Tests for codeword validation."""

import json

import pytest

from app.codeword import check_codeword_answer
from app.puzzle_validation import validate_puzzle

pytestmark = pytest.mark.unit

# CAT / A#O / BOW
CELLS = [[1, 2, 3], [2, 0, 4], [5, 4, 6]]
ANSWER = "CATA#OBOW"


def _question(**overrides) -> str:
    data = {"prompt": "Crack it", "cells": CELLS, "givens": {"2": "A"}, **overrides}
    return json.dumps(data)


def test_valid():
    validate_puzzle("codeword", _question(), ANSWER)


@pytest.mark.parametrize("rows, cols", [(16, 16), (25, 25), (3, 25), (25, 3)])
def test_large_grid_valid(rows, cols):
    # Pad the valid mini with blocked cells to exercise the full grid dimensions.
    cells = [row + [0] * (cols - 3) for row in CELLS]
    cells += [[0] * cols for _ in range(rows - 3)]
    letters = {1: "C", 2: "A", 3: "T", 4: "O", 5: "B", 6: "W", 0: "#"}
    answer = "".join(letters[code] for row in cells for code in row)
    validate_puzzle("codeword", _question(cells=cells), answer)


@pytest.mark.parametrize("rows, cols", [(26, 3), (3, 26), (2, 3), (3, 2)])
def test_out_of_bounds_rejected(rows, cols):
    with pytest.raises(ValueError, match="3–25"):
        validate_puzzle(
            "codeword",
            _question(cells=[[1] * cols for _ in range(rows)]),
            "A" * (rows * cols),
        )


def test_black_squares_must_match():
    with pytest.raises(ValueError, match="black squares"):
        validate_puzzle("codeword", _question(), "CAT#AOBOW")


def test_same_code_same_letter():
    with pytest.raises(ValueError, match="code 2 must always"):
        validate_puzzle("codeword", _question(), "CATB#OBOW")


def test_different_codes_different_letters():
    with pytest.raises(ValueError, match="different letters"):
        validate_puzzle("codeword", _question(), "CATA#OBOC")


def test_given_must_match_answer():
    with pytest.raises(ValueError, match="given"):
        validate_puzzle("codeword", _question(givens={"2": "B"}), ANSWER)


def test_code_out_of_range():
    with pytest.raises(ValueError, match="0 \\(black\\) to 26"):
        validate_puzzle("codeword", _question(cells=[[1, 2, 27]] * 3), "ABC" * 3)


def test_ragged_rejected():
    with pytest.raises(ValueError, match="same length"):
        validate_puzzle("codeword", _question(cells=[[1, 2, 3], [4, 5], [6, 7, 8]]), ANSWER)


def test_lowercase_answer_rejected():
    with pytest.raises(ValueError, match="uppercase"):
        validate_puzzle("codeword", _question(), "cata#obow")


def test_authored_answer_must_be_all_valid_words():
    with pytest.raises(ValueError, match="invalid words: XAB"):
        validate_puzzle("codeword", _question(), "XATA#OBOW")


def test_guess_accepts_any_valid_fill_not_just_the_authored_one():
    assert check_codeword_answer(_question(), "CATA#OBOY")  # TOY instead of TOW


def test_guess_is_case_insensitive():
    assert check_codeword_answer(_question(), "cata#obow")


def test_guess_with_invalid_word_rejected():
    assert not check_codeword_answer(_question(), "XATA#OBOW")  # XAB


def test_guess_must_use_one_letter_per_code():
    assert not check_codeword_answer(_question(), "CATA#OBOC")  # C twice
    assert not check_codeword_answer(_question(), "CATB#OBOW")  # code 2 is A and B


def test_guess_must_keep_givens():
    assert not check_codeword_answer(_question(givens={"2": "A"}), "CETE#OBOW")


def test_guess_wrong_shape_rejected():
    assert not check_codeword_answer(_question(), "CATA#OBO")
    assert not check_codeword_answer(_question(), "CATAXOBOW")
    assert not check_codeword_answer("not json", ANSWER)
