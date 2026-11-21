"""Answer checking for word squares: row N and column N spell the same word."""

import json
import re

from .word_ladder_v2 import is_dictionary_word


def invalid_square_reason(size: int, grid: str) -> str | None:
    """None if grid (row-major, size×size) is a symmetric square of valid words."""
    if len(grid) != size * size or not re.fullmatch(r"[A-Z]+", grid):
        return f"must be {size * size} letters A–Z"
    rows = [grid[i : i + size] for i in range(0, len(grid), size)]
    if any(rows[r][c] != rows[c][r] for r in range(size) for c in range(r)):
        return "rows and columns must spell the same words"
    bad = [w for w in rows if not is_dictionary_word(w.lower())]
    return f"invalid words: {', '.join(bad)}" if bad else None


def check_word_square_answer(question: str, guess: str) -> bool:
    try:
        size = int(json.loads(question)["size"])
    except (ValueError, KeyError, TypeError):
        return False
    return invalid_square_reason(size, guess.strip().upper()) is None
