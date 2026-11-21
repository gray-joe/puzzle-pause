"""Answer checking for number squares: every row and column equation must hold."""

import json
from fractions import Fraction

OPS = {"+", "-", "*", "/"}
MAX_VALUE = 99


def evaluate(numbers: list[int], ops: list[str]) -> Fraction | None:
    """a op b op c with ×/÷ before +/−; None on division by zero."""
    terms = [Fraction(numbers[0])]
    signs = [1]
    for op, n in zip(ops, numbers[1:]):
        if op in "+-":
            terms.append(Fraction(n))
            signs.append(1 if op == "+" else -1)
        elif op == "*":
            terms[-1] *= n
        elif n == 0:
            return None
        else:
            terms[-1] /= n
    return sum(s * t for s, t in zip(signs, terms))


def parse_numbers(value: str) -> list[int] | None:
    parts = [p.strip() for p in value.split(",")]
    if len(parts) != 9 or not all(p.isdigit() and int(p) <= MAX_VALUE for p in parts):
        return None
    return [int(p) for p in parts]


def invalid_reason(data: dict, numbers: list[int]) -> str | None:
    """None if numbers (row-major) keep the givens and satisfy all six equations."""
    for i, given in enumerate(data["cells"]):
        if given is not None and numbers[i] != given:
            return f"must keep the given number in cell {i + 1}"
    for r in range(3):
        row = numbers[r * 3 : r * 3 + 3]
        if evaluate(row, data["row_ops"][r]) != data["row_results"][r]:
            return f"row {r + 1} doesn't equal {data['row_results'][r]}"
    for c in range(3):
        col = numbers[c::3]
        if evaluate(col, data["col_ops"][c]) != data["col_results"][c]:
            return f"column {c + 1} doesn't equal {data['col_results'][c]}"
    return None


def check_number_square_answer(question: str, guess: str) -> bool:
    numbers = parse_numbers(guess)
    try:
        data = json.loads(question)
        return numbers is not None and invalid_reason(data, numbers) is None
    except (ValueError, KeyError, IndexError, TypeError):
        return False
