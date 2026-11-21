"""Answer checking for codeword puzzles: any consistent fill of valid words is correct."""

import json
import re

from .word_ladder_v2 import is_dictionary_word


def grid_words(guess: str, cols: int) -> list[str]:
    """Across then down runs of 2+ letters in a row-major grid ('#' = black)."""
    rows = [guess[i : i + cols] for i in range(0, len(guess), cols)]
    columns = ["".join(col) for col in zip(*rows)]
    return [w for line in (*rows, *columns) for w in re.findall(r"[^#]{2,}", line)]


def check_codeword_answer(question: str, guess: str) -> bool:
    try:
        data = json.loads(question)
        cells = [c for row in data["cells"] for c in row]
        cols = len(data["cells"][0])
        givens = {int(k): v for k, v in data["givens"].items()}
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        return False
    guess = guess.strip().upper()
    if len(guess) != len(cells):
        return False

    letter_for: dict[int, str] = {}
    for code, ch in zip(cells, guess):
        if (code == 0) != (ch == "#") or (code and not re.fullmatch(r"[A-Z]", ch)):
            return False
        if code and letter_for.setdefault(code, ch) != ch:
            return False
    if len(set(letter_for.values())) != len(letter_for):
        return False
    if any(letter_for.get(code) != letter for code, letter in givens.items()):
        return False
    return all(is_dictionary_word(w.lower()) for w in grid_words(guess, cols))
