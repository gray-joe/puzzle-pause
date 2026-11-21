"""Tests for sudoku validation."""

import json

import pytest

from app.puzzle_validation import validate_puzzle

pytestmark = pytest.mark.unit

GRID = "000010002005000600870000005340100026100000040000009008400000000087003090203400080"
ANSWER = "634915872915872634872634915349158726158726349726349158491587263587263491263491587"


def _question(grid: str = GRID) -> str:
    return json.dumps({"prompt": "Sudoku", "grid": grid})


def test_valid():
    validate_puzzle("sudoku", _question(), ANSWER)


def test_answer_must_keep_givens():
    bad = ANSWER[:4] + "2" + ANSWER[5:]  # cell 4 is a given 1
    with pytest.raises(ValueError, match="given digits"):
        validate_puzzle("sudoku", _question(), bad)


def test_answer_must_be_valid_solution():
    grid = "0" * 81
    bad = "1" * 81
    with pytest.raises(ValueError, match="not a valid solution"):
        validate_puzzle("sudoku", _question(grid), bad)


def test_multiple_solutions_rejected():
    with pytest.raises(ValueError, match="exactly one solution"):
        validate_puzzle("sudoku", _question("0" * 81), ANSWER)


def test_bad_grid_length_rejected():
    with pytest.raises(ValueError, match="81 digits"):
        validate_puzzle("sudoku", _question(GRID[:-1]), ANSWER)


def test_bad_answer_length_rejected():
    with pytest.raises(ValueError, match="81 digits"):
        validate_puzzle("sudoku", _question(), ANSWER[:-1])
