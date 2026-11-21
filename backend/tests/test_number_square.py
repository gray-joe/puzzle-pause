"""Tests for number square validation and answer checking."""

import json

import pytest

from app.number_square import check_number_square_answer, evaluate
from app.puzzle_validation import validate_puzzle

pytestmark = pytest.mark.unit

PLUS = [["+", "+"]] * 3


def _question(**overrides) -> str:
    data = {
        "prompt": "Fill",
        "cells": [None] * 9,
        "row_ops": PLUS,
        "col_ops": PLUS,
        "row_results": [3, 3, 3],
        "col_results": [3, 3, 3],
        **overrides,
    }
    return json.dumps(data)


# 2 + 3 * 4 = 14 / 5 - 1 + 6 = 10 / 3 * 2 - 2 = 4; columns 17, 5, 1
MIXED = _question(
    cells=[2, None, 4, None, 1, None, 3, None, 2],
    row_ops=[["+", "*"], ["-", "+"], ["*", "-"]],
    col_ops=[["+", "*"], ["*", "+"], ["-", "/"]],
    row_results=[14, 10, 4],
    col_results=[17, 5, 1],
)
MIXED_ANSWER = "2,3,4,5,1,6,3,2,2"


def test_evaluate_precedence():
    assert evaluate([2, 3, 4], ["+", "*"]) == 14
    assert evaluate([4, 6, 2], ["-", "/"]) == 1
    assert evaluate([1, 1, 0], ["+", "/"]) is None


def test_valid():
    validate_puzzle("number-square", _question(), "1,1,1,1,1,1,1,1,1")
    validate_puzzle("number-square", MIXED, MIXED_ANSWER)


def test_wrong_row_rejected():
    with pytest.raises(ValueError, match="row 1 doesn't equal 3"):
        validate_puzzle("number-square", _question(), "1,1,2,1,1,1,1,1,1")


def test_wrong_column_rejected():
    with pytest.raises(ValueError, match="column 1 doesn't equal 3"):
        validate_puzzle("number-square", _question(), "1,1,1,1,1,1,0,1,2")


def test_answer_must_keep_givens():
    with pytest.raises(ValueError, match="given number in cell 1"):
        validate_puzzle("number-square", _question(cells=[2] + [None] * 8), "1,1,1,1,1,1,1,1,1")


def test_bad_structure_rejected():
    with pytest.raises(ValueError, match="'row_ops'"):
        validate_puzzle("number-square", _question(row_ops=[["+", "x"]] * 3), "1,1,1,1,1,1,1,1,1")
    with pytest.raises(ValueError, match="9 entries"):
        validate_puzzle("number-square", _question(cells=[None] * 8), "1,1,1,1,1,1,1,1,1")
    with pytest.raises(ValueError, match="9 comma-separated"):
        validate_puzzle("number-square", _question(), "1,1,1")


def test_guess_accepts_any_valid_fill():
    assert check_number_square_answer(_question(), "1,1,1,1,1,1,1,1,1")
    assert check_number_square_answer(_question(), "0,1,2,1,1,1,2,1,0")  # not the authored one
    assert check_number_square_answer(MIXED, MIXED_ANSWER)


def test_guess_rejected_when_equations_or_givens_fail():
    assert not check_number_square_answer(_question(), "1,1,1,1,1,1,1,1,2")
    assert not check_number_square_answer(MIXED, "2,3,4,5,1,6,3,2,3")
    assert not check_number_square_answer(MIXED, "3,2,4,5,1,6,3,2,2")  # moves a given
    assert not check_number_square_answer(_question(), "1,1,1")
    assert not check_number_square_answer(_question(), "a,b,c,d,e,f,g,h,i")
    assert not check_number_square_answer("not json", "1,1,1,1,1,1,1,1,1")
