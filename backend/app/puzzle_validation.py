"""
Puzzle validation service.

Each validator raises ValueError with a descriptive message if the puzzle
data is structurally invalid. Validators are intentionally strict about
format but lenient about content (e.g. we don't verify a maths answer is
numerically correct, only that it looks like a number).
"""

import json
import re

from .chess_utils import validate_chess_puzzle
from .number_square import (
    MAX_VALUE,
    OPS,
    invalid_reason,
    parse_numbers,
)
from .word_square import invalid_square_reason
from .codeword import check_codeword_answer, grid_words
from .word_ladder_v2 import is_dictionary_word, validate_word_ladder_v2_puzzle


def validate_puzzle(puzzle_type: str, question: str, answer: str) -> None:
    """Validate question and answer for the given puzzle type.

    Raises ValueError with a human-readable message on failure.
    """
    validators = {
        "choice": _validate_choice,
        "match": _validate_match,
        "order": _validate_order,
        "connections": _validate_connections,
        "numgrid": _validate_numgrid,
        "countdown": _validate_countdown,
        "scrabble": _validate_scrabble,
        "word-wheel": _validate_word_wheel,
        "image-tap": _validate_image_tap,
        "image-order": _validate_image_order,
        "image-word": _validate_image_word,
        "wordsearch": _validate_wordsearch,
        "clue-reveal": _validate_clue_reveal,
        "chess": _validate_chess,
        "word-ladder-v2": _validate_word_ladder_v2,
        "crossword": _validate_crossword,
        "sudoku": _validate_sudoku,
        "codeword": _validate_codeword,
        "word-square": _validate_word_square,
        "number-square": _validate_number_square,
        "canvas": _validate_canvas,
    }
    validator = validators.get(puzzle_type)
    if validator:
        validator(question, answer)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _parse_json_question(question: str, required_keys: list[str]) -> dict:
    try:
        data = json.loads(question)
    except json.JSONDecodeError as e:
        raise ValueError(f"question must be valid JSON: {e}")
    if not isinstance(data, dict):
        raise ValueError("question JSON must be an object")
    for key in required_keys:
        if key not in data:
            raise ValueError(f"question JSON missing required field: '{key}'")
    return data


def _parse_index_answer(
    answer: str, expected_length: int, label: str = "answer"
) -> list[int]:
    """Parse a comma-separated list of integers and validate it covers 0..n-1 exactly once."""
    parts = [p.strip() for p in answer.split(",")]
    if len(parts) != expected_length:
        raise ValueError(
            f"{label} must have {expected_length} comma-separated indices "
            f"(one per item), got {len(parts)}"
        )
    try:
        indices = [int(p) for p in parts]
    except ValueError:
        raise ValueError(f"{label} must contain only integers separated by commas")
    valid = set(range(expected_length))
    if set(indices) != valid:
        raise ValueError(
            f"{label} must be a permutation of indices 0–{expected_length - 1}"
        )
    return indices


# ---------------------------------------------------------------------------
# Per-type validators
# ---------------------------------------------------------------------------


def _validate_choice(question: str, answer: str) -> None:
    """choice — question: 'prompt|OptionA|OptionB|...', answer: single letter A/B/C/..."""
    parts = question.split("|")
    if len(parts) < 3:
        raise ValueError(
            "choice question must be 'prompt|OptionA|OptionB|...' with at least 2 options"
        )
    options = parts[1:]

    if not re.fullmatch(r"[A-Za-z]", answer.strip()):
        raise ValueError("choice answer must be a single letter (e.g. A, B, C)")

    answer_index = ord(answer.strip().upper()) - ord("A")
    if answer_index < 0 or answer_index >= len(options):
        raise ValueError(
            f"choice answer '{answer.strip().upper()}' does not correspond to any option "
            f"(valid: A–{chr(ord('A') + len(options) - 1)})"
        )


def _validate_match(question: str, answer: str) -> None:
    """match — question JSON with left/right arrays; answer is a permutation of right indices."""
    data = _parse_json_question(question, ["prompt", "left", "right"])
    left = data["left"]
    right = data["right"]
    if not isinstance(left, list) or not isinstance(right, list):
        raise ValueError("match question 'left' and 'right' must be arrays")
    if len(left) != len(right):
        raise ValueError(
            f"match question 'left' ({len(left)}) and 'right' ({len(right)}) must have equal length"
        )
    if len(left) < 2:
        raise ValueError("match question must have at least 2 items in each column")
    _parse_index_answer(answer, len(right))


def _validate_order(question: str, answer: str) -> None:
    """order — question JSON with items array; answer is a permutation of indices."""
    data = _parse_json_question(question, ["prompt", "items"])
    items = data["items"]
    if not isinstance(items, list):
        raise ValueError("order question 'items' must be an array")
    if len(items) < 2:
        raise ValueError("order question must have at least 2 items")
    _parse_index_answer(answer, len(items))


def _validate_connections(question: str, answer: str) -> None:
    """connections — JSON with items/categories; answer is pipe-separated index groups."""
    data = _parse_json_question(question, ["prompt", "items", "categories"])
    items = data["items"]
    categories = data["categories"]
    if not isinstance(items, list) or not isinstance(categories, list):
        raise ValueError("connections question 'items' and 'categories' must be arrays")
    if len(categories) < 2:
        raise ValueError("connections question must have at least 2 categories")
    if len(items) < len(categories):
        raise ValueError(
            "connections question must have at least as many items as categories"
        )
    if len(items) % len(categories) != 0:
        raise ValueError(
            f"connections items ({len(items)}) must divide evenly across categories ({len(categories)})"
        )

    groups_raw = answer.split("|")
    if len(groups_raw) != len(categories):
        raise ValueError(
            f"connections answer must have {len(categories)} pipe-separated groups "
            f"(one per category), got {len(groups_raw)}"
        )

    group_size = len(items) // len(categories)
    all_indices: list[int] = []
    for i, group in enumerate(groups_raw):
        parts = [p.strip() for p in group.split(",")]
        if len(parts) != group_size:
            raise ValueError(
                f"connections answer group {i + 1} must have {group_size} indices, got {len(parts)}"
            )
        try:
            indices = [int(p) for p in parts]
        except ValueError:
            raise ValueError(
                f"connections answer group {i + 1} must contain only integers"
            )
        all_indices.extend(indices)

    if set(all_indices) != set(range(len(items))) or len(all_indices) != len(items):
        raise ValueError(
            f"connections answer must cover each item index (0–{len(items) - 1}) exactly once"
        )


def _validate_numgrid(question: str, answer: str) -> None:
    """numgrid — JSON with a grid array containing exactly one null; answer is a number."""
    data = _parse_json_question(question, ["prompt", "grid"])
    grid = data["grid"]
    if not isinstance(grid, list):
        raise ValueError("numgrid question 'grid' must be an array")
    null_count = sum(1 for cell in grid if cell is None)
    if null_count != 1:
        raise ValueError(
            f"numgrid question 'grid' must contain exactly one null, found {null_count}"
        )
    if not re.fullmatch(r"-?\d+(\.\d+)?", answer.strip()):
        raise ValueError("numgrid answer must be a number")


def _validate_countdown(question: str, answer: str) -> None:
    """countdown — JSON with target/numbers/operators; answer is a number."""
    data = _parse_json_question(question, ["prompt", "target", "numbers", "operators"])
    if not isinstance(data["numbers"], list) or len(data["numbers"]) < 1:
        raise ValueError("countdown question 'numbers' must be a non-empty array")
    if not isinstance(data["target"], (int, float)):
        raise ValueError("countdown question 'target' must be a number")
    if not re.fullmatch(r"-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?", answer.strip()):
        raise ValueError("countdown answer must be a number")
    if float(answer) != float(data["target"]):
        raise ValueError("countdown answer must match the target")


def _validate_scrabble(question: str, answer: str) -> None:
    """scrabble — JSON with board/modifiers/rack; answer is 'word score'."""
    data = _parse_json_question(question, ["prompt", "board", "modifiers", "rack"])
    for field in ("board", "modifiers", "rack"):
        if not isinstance(data[field], list):
            raise ValueError(f"scrabble question '{field}' must be an array")
    if not re.fullmatch(r"[A-Za-z]+ \d+", answer.strip()):
        raise ValueError("scrabble answer must be 'word score' (e.g. 'romance 34')")


def _validate_word_wheel(question: str, answer: str) -> None:
    """word-wheel — JSON with wheels array; answer has one word per wheel."""
    data = _parse_json_question(question, ["prompt", "wheels"])
    wheels = data["wheels"]
    if not isinstance(wheels, list) or len(wheels) < 1:
        raise ValueError("word-wheel question 'wheels' must be a non-empty array")
    for i, wheel in enumerate(wheels):
        if not isinstance(wheel, dict) or "letters" not in wheel:
            raise ValueError(
                f"word-wheel question wheel {i + 1} must have a 'letters' field"
            )
        if not isinstance(wheel["letters"], list):
            raise ValueError(
                f"word-wheel question wheel {i + 1} 'letters' must be an array"
            )

    answer_words = answer.strip().split()
    if len(answer_words) != len(wheels):
        raise ValueError(
            f"word-wheel answer must have {len(wheels)} word(s) (one per wheel), got {len(answer_words)}"
        )


def _validate_image_tap(question: str, answer: str) -> None:
    """image-tap — JSON with image_url; answer is 'x,y' floats in [0, 1]."""
    _parse_json_question(question, ["prompt", "image_url"])
    parts = answer.strip().split(",")
    if len(parts) != 2:
        raise ValueError("image-tap answer must be 'x,y' coordinates (e.g. '0.5,0.75')")
    try:
        x, y = float(parts[0]), float(parts[1])
    except ValueError:
        raise ValueError("image-tap answer coordinates must be numbers")
    if not (0.0 <= x <= 1.0 and 0.0 <= y <= 1.0):
        raise ValueError("image-tap answer coordinates must be between 0 and 1")


def _validate_image_order(question: str, answer: str) -> None:
    """image-order — JSON with images array; answer is a permutation of indices."""
    data = _parse_json_question(question, ["prompt", "images"])
    images = data["images"]
    if not isinstance(images, list) or len(images) < 2:
        raise ValueError(
            "image-order question 'images' must be an array with at least 2 items"
        )
    _parse_index_answer(answer, len(images))


def _validate_image_word(question: str, answer: str) -> None:
    """image-word — JSON with image_url; answer is freeform text (non-empty)."""
    _parse_json_question(question, ["prompt", "image_url"])
    if not answer.strip():
        raise ValueError("image-word answer must not be empty")


def _validate_wordsearch(question: str, answer: str) -> None:
    """wordsearch — question must contain 'Find:' section; answer is the word(s) to find."""
    if "Find:" not in question and "find:" not in question.lower():
        raise ValueError(
            "wordsearch question must contain 'Find: WORD' specifying the target word(s)"
        )
    if not answer.strip():
        raise ValueError("wordsearch answer must not be empty")


def _validate_chess(question: str, answer: str) -> None:
    """chess — JSON with FEN; answer is the mating move in SAN or UCI."""
    validate_chess_puzzle(question, answer)


def _validate_word_ladder_v2(question: str, answer: str) -> None:
    """word-ladder-v2 — two endpoints and a dictionary-valid reference path."""
    validate_word_ladder_v2_puzzle(question, answer)


def crossword_numbers(layout: list[str]) -> tuple[list[str], list[str]]:
    """Return (across, down) clue numbers for a layout of '.' (white) and '#' (black)."""
    across: list[str] = []
    down: list[str] = []
    n = 0
    rows, cols = len(layout), len(layout[0])

    def white(r: int, c: int) -> bool:
        return 0 <= r < rows and 0 <= c < cols and layout[r][c] == "."

    for r in range(rows):
        for c in range(cols):
            if not white(r, c):
                continue
            starts_across = not white(r, c - 1) and white(r, c + 1)
            starts_down = not white(r - 1, c) and white(r + 1, c)
            if starts_across or starts_down:
                n += 1
                if starts_across:
                    across.append(str(n))
                if starts_down:
                    down.append(str(n))
    return across, down


def _validate_crossword(question: str, answer: str) -> None:
    """crossword — JSON with layout ('.'/'#' rows) and across/down clues; answer is the
    grid row-major with '#' for blacks (e.g. 'CAT#...')."""
    data = _parse_json_question(question, ["prompt", "layout", "clues"])
    layout = data["layout"]
    if not isinstance(layout, list) or not all(isinstance(r, str) for r in layout):
        raise ValueError("crossword question 'layout' must be an array of strings")
    if not 3 <= len(layout) <= 25:
        raise ValueError("crossword layout must have 3–25 rows")
    cols = len(layout[0])
    if not 3 <= cols <= 25 or any(len(r) != cols for r in layout):
        raise ValueError("crossword layout rows must all be the same length (3–25)")
    if any(ch not in ".#" for r in layout for ch in r):
        raise ValueError("crossword layout may only contain '.' and '#'")

    expected = "".join(layout)
    if len(answer) != len(expected):
        raise ValueError(
            f"crossword answer must be {len(expected)} characters (rows × cols), got {len(answer)}"
        )
    for i, (lay, ans) in enumerate(zip(expected, answer)):
        if (lay == "#") != (ans == "#"):
            raise ValueError(
                f"crossword answer black squares must match layout (cell {i})"
            )
        if lay == "." and not re.fullmatch(r"[A-Z]", ans):
            raise ValueError(
                f"crossword answer letters must be uppercase A–Z (cell {i})"
            )

    clues = data["clues"]
    if not isinstance(clues, dict):
        raise ValueError("crossword question 'clues' must be an object")
    across, down = crossword_numbers(layout)
    if not across and not down:
        raise ValueError("crossword layout has no words")
    for direction, numbers in (("across", across), ("down", down)):
        given = clues.get(direction, {})
        if not isinstance(given, dict):
            raise ValueError(f"crossword clues.{direction} must be an object")
        if set(given) != set(numbers):
            raise ValueError(
                f"crossword {direction} clues must be numbered {', '.join(numbers) or '(none)'}"
            )
        if any(not isinstance(v, str) or not v.strip() for v in given.values()):
            raise ValueError(f"crossword {direction} clues must be non-empty strings")


def _count_sudoku_solutions(grid: list[int], limit: int = 2) -> int:
    """Backtracking count of solutions (stops at `limit`); picks the most-constrained cell."""

    def options(i: int) -> set[int]:
        r, c = divmod(i, 9)
        used = {grid[r * 9 + k] for k in range(9)} | {grid[k * 9 + c] for k in range(9)}
        br, bc = r - r % 3, c - c % 3
        used |= {grid[(br + a) * 9 + bc + b] for a in range(3) for b in range(3)}
        return set(range(1, 10)) - used

    empty = [i for i, v in enumerate(grid) if v == 0]
    if not empty:
        return 1
    cell, opts = min(((i, options(i)) for i in empty), key=lambda t: len(t[1]))
    total = 0
    for v in opts:
        grid[cell] = v
        total += _count_sudoku_solutions(grid, limit - total)
        grid[cell] = 0
        if total >= limit:
            break
    return total


def _validate_sudoku(question: str, answer: str) -> None:
    """sudoku — JSON with prompt and grid (81 chars, '0' for blanks); answer is the 81-digit
    solution. The puzzle must have exactly one solution."""
    data = _parse_json_question(question, ["prompt", "grid"])
    grid = data["grid"]
    if not isinstance(grid, str) or not re.fullmatch(r"[0-9]{81}", grid):
        raise ValueError("sudoku question 'grid' must be 81 digits (0 for blanks)")
    if not re.fullmatch(r"[1-9]{81}", answer):
        raise ValueError("sudoku answer must be 81 digits 1–9")
    if any(g != "0" and g != a for g, a in zip(grid, answer)):
        raise ValueError("sudoku answer must keep the given digits")
    units = [range(r * 9, r * 9 + 9) for r in range(9)]
    units += [range(c, 81, 9) for c in range(9)]
    units += [
        [(br + a) * 9 + bc + b for a in range(3) for b in range(3)]
        for br in (0, 3, 6)
        for bc in (0, 3, 6)
    ]
    if any(len({answer[i] for i in unit}) != 9 for unit in units):
        raise ValueError("sudoku answer is not a valid solution")
    if _count_sudoku_solutions([int(g) for g in grid]) != 1:
        raise ValueError("sudoku puzzle must have exactly one solution")


def _validate_codeword(question: str, answer: str) -> None:
    """codeword — JSON with prompt, cells (rows of 0 = black or 1–26 = letter code) and givens
    (code -> revealed letter); answer is the grid row-major with '#' for blacks."""
    data = _parse_json_question(question, ["prompt", "cells", "givens"])
    cells = data["cells"]
    if not isinstance(cells, list) or not all(isinstance(r, list) for r in cells):
        raise ValueError("codeword question 'cells' must be an array of arrays")
    if not 3 <= len(cells) <= 25:
        raise ValueError("codeword cells must have 3–25 rows")
    cols = len(cells[0])
    if not 3 <= cols <= 25 or any(len(r) != cols for r in cells):
        raise ValueError("codeword cell rows must all be the same length (3–25)")
    flat = [c for r in cells for c in r]
    if any(type(c) is not int or not 0 <= c <= 26 for c in flat):
        raise ValueError("codeword cells must be integers 0 (black) to 26")
    if len(answer) != len(flat):
        raise ValueError(
            f"codeword answer must be {len(flat)} characters (rows × cols), got {len(answer)}"
        )

    letter_for: dict[int, str] = {}
    for i, (code, ch) in enumerate(zip(flat, answer)):
        if (code == 0) != (ch == "#"):
            raise ValueError(f"codeword answer black squares must match cells (cell {i})")
        if code and not re.fullmatch(r"[A-Z]", ch):
            raise ValueError(f"codeword answer letters must be uppercase A–Z (cell {i})")
        if code and letter_for.setdefault(code, ch) != ch:
            raise ValueError(f"codeword code {code} must always be the same letter")
    if len(set(letter_for.values())) != len(letter_for):
        raise ValueError("codeword codes must map to different letters")

    givens = data["givens"]
    if not isinstance(givens, dict):
        raise ValueError("codeword 'givens' must be an object")
    for key, letter in givens.items():
        if not key.isdigit() or letter_for.get(int(key)) != letter:
            raise ValueError(f"codeword given {key}={letter!r} doesn't match the answer")
    if not check_codeword_answer(question, answer):
        invalid = [
            w for w in grid_words(answer, cols) if not is_dictionary_word(w.lower())
        ]
        raise ValueError(f"codeword answer contains invalid words: {', '.join(invalid)}")


def _validate_word_square(question: str, answer: str) -> None:
    """word-square — JSON with prompt, size (3–6) and one clue per word; answer is the
    size×size grid row-major (row N and column N are the same word)."""
    data = _parse_json_question(question, ["prompt", "size", "clues"])
    size = data["size"]
    if type(size) is not int or not 3 <= size <= 6:
        raise ValueError("word-square size must be an integer 3–6")
    clues = data["clues"]
    if (
        not isinstance(clues, list)
        or len(clues) != size
        or any(not isinstance(c, str) or not c.strip() for c in clues)
    ):
        raise ValueError(f"word-square needs {size} non-empty clues")
    if reason := invalid_square_reason(size, answer):
        raise ValueError(f"word-square answer {reason}")


def _validate_number_square(question: str, answer: str) -> None:
    """number-square — 3×3 numbers joined by row/column operators (+ - * /, ×/÷ first).
    JSON: prompt, cells (9, null = blank, else a given), row_ops/col_ops (3 × 2 operators),
    row_results/col_results (3 integers). Answer: the 9 numbers, comma-separated."""
    data = _parse_json_question(
        question,
        ["prompt", "cells", "row_ops", "col_ops", "row_results", "col_results"],
    )

    def is_int(v: object) -> bool:
        return type(v) is int

    cells = data["cells"]
    if (
        not isinstance(cells, list)
        or len(cells) != 9
        or any(c is not None and not (is_int(c) and 0 <= c <= MAX_VALUE) for c in cells)
    ):
        raise ValueError(f"number-square 'cells' must be 9 entries, null or 0–{MAX_VALUE}")
    for key in ("row_ops", "col_ops"):
        ops = data[key]
        if (
            not isinstance(ops, list)
            or len(ops) != 3
            or any(
                not isinstance(pair, list)
                or len(pair) != 2
                or any(op not in OPS for op in pair)
                for pair in ops
            )
        ):
            raise ValueError(f"number-square '{key}' must be 3 pairs of + - * /")
    for key in ("row_results", "col_results"):
        results = data[key]
        if not isinstance(results, list) or len(results) != 3 or not all(map(is_int, results)):
            raise ValueError(f"number-square '{key}' must be 3 integers")

    numbers = parse_numbers(answer)
    if numbers is None:
        raise ValueError(
            f"number-square answer must be 9 comma-separated numbers 0–{MAX_VALUE}"
        )
    if reason := invalid_reason(data, numbers):
        raise ValueError(f"number-square answer {reason}")


CANVAS_COLOR = re.compile(r"none|#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}")
CANVAS_MAX_SHAPES = 200
CANVAS_MAX_BYTES = 50_000
# Numeric fields per shape type; all shapes also take optional fill/stroke/strokeWidth.
CANVAS_SHAPES = {
    "rect": ("x", "y", "w", "h"),
    "ellipse": ("cx", "cy", "rx", "ry"),
    "line": ("x1", "y1", "x2", "y2"),
    "path": (),
    "text": ("x", "y", "size"),
}


def _canvas_number(value: object) -> bool:
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and -1000 <= value <= 3000
    )


def _validate_canvas(question: str, answer: str) -> None:
    """canvas — JSON with prompt and shapes (rect/ellipse/line/path/text drawn in an 800×600
    scene); answer is freeform text (non-empty)."""
    if len(question) > CANVAS_MAX_BYTES:
        raise ValueError("canvas scene is too large")
    data = _parse_json_question(question, ["prompt", "shapes"])
    shapes = data["shapes"]
    if not isinstance(shapes, list) or not 1 <= len(shapes) <= CANVAS_MAX_SHAPES:
        raise ValueError(f"canvas needs 1–{CANVAS_MAX_SHAPES} shapes")
    background = data.get("background", "#ffffff")
    if not isinstance(background, str) or not CANVAS_COLOR.fullmatch(background):
        raise ValueError("canvas background must be a #rgb/#rrggbb colour")

    for i, shape in enumerate(shapes, 1):
        kind = shape.get("type") if isinstance(shape, dict) else None
        if kind not in CANVAS_SHAPES:
            raise ValueError(f"canvas shape {i} has an unknown type")
        if not all(_canvas_number(shape.get(f)) for f in CANVAS_SHAPES[kind]):
            raise ValueError(f"canvas shape {i} has invalid coordinates")
        for key in ("fill", "stroke"):
            color = shape.get(key, "none")
            if not isinstance(color, str) or not CANVAS_COLOR.fullmatch(color):
                raise ValueError(f"canvas shape {i} {key} must be a #rgb/#rrggbb colour")
        width = shape.get("strokeWidth", 1)
        if not _canvas_number(width) or not 0 <= width <= 50:
            raise ValueError(f"canvas shape {i} strokeWidth must be 0–50")
        if kind == "path":
            points = shape.get("points")
            if (
                not isinstance(points, list)
                or not 2 <= len(points) <= 2000
                or not all(
                    isinstance(p, list) and len(p) == 2 and all(map(_canvas_number, p))
                    for p in points
                )
            ):
                raise ValueError(f"canvas shape {i} path needs 2–2000 [x, y] points")
        if kind == "text":
            text = shape.get("text")
            if not isinstance(text, str) or not 1 <= len(text) <= 100:
                raise ValueError(f"canvas shape {i} text must be 1–100 characters")
    if not answer.strip():
        raise ValueError("canvas answer must not be empty")


def _validate_clue_reveal(question: str, answer: str) -> None:
    """clue-reveal — JSON with prompt and clues array (min 2); answer is freeform text."""
    data = _parse_json_question(question, ["prompt", "clues"])
    clues = data["clues"]
    if not isinstance(clues, list):
        raise ValueError("clue-reveal question 'clues' must be an array")
    if len(clues) < 2:
        raise ValueError(
            "clue-reveal question must have at least 2 clues (first shown automatically, rest revealed for -10 pts each)"
        )
    if any(not isinstance(c, str) or not c.strip() for c in clues):
        raise ValueError(
            "clue-reveal question 'clues' must be an array of non-empty strings"
        )
    if not answer.strip():
        raise ValueError("clue-reveal answer must not be empty")
