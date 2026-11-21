"""Submission-only feedback: cell positions, never replacement letters or solutions."""

import json
import re

from .word_ladder_v2 import is_dictionary_word


def grid_error_cells(
    puzzle_type: str, question: str, answer: str, guess: str
) -> list[int]:
    guess = guess.strip().upper()
    if puzzle_type in {"crossword", "sudoku"}:
        if len(guess) != len(answer):
            return []
        return [
            i
            for i, (actual, expected) in enumerate(zip(guess, answer.upper()))
            if actual != expected
        ]
    if puzzle_type != "codeword":
        return []

    try:
        data = json.loads(question)
        cells = [code for row in data["cells"] for code in row]
        cols = len(data["cells"][0])
        givens = {int(code): letter.upper() for code, letter in data["givens"].items()}
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        return []
    if not cols or len(cells) % cols or len(guess) != len(cells):
        return []
    errors: set[int] = set()
    letters = {
        code: {guess[i] for i, c in enumerate(cells) if c == code}
        for code in set(cells)
        if code
    }
    for i, (code, ch) in enumerate(zip(cells, guess)):
        if not code:
            if ch != "#":
                errors.add(i)
            continue
        if (
            not re.fullmatch(r"[A-Z]", ch)
            or len(letters[code]) != 1
            or any(ch in values for other, values in letters.items() if other != code)
            or (code in givens and ch != givens[code])
        ):
            errors.add(i)

    # Mark whole rejected words: dictionary rules cannot identify a single wrong letter.
    lines = [list(range(start, start + cols)) for start in range(0, len(cells), cols)]
    lines += [list(range(col, len(cells), cols)) for col in range(cols)]
    for line in lines:
        text = "".join(guess[i] if cells[i] else "#" for i in line)
        for run in re.finditer(r"[^#]{2,}", text):
            if not is_dictionary_word(run.group().lower()):
                errors.update(line[run.start() : run.end()])
    return sorted(errors)
