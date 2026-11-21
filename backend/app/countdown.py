"""Check submitted Countdown tiles without executing player-supplied code."""

import ast
import json
import operator
import re
from collections import Counter
from fractions import Fraction

OPERATIONS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
}
DISPLAY_OPERATORS = {"×": "*", "÷": "/"}
NUMBER = re.compile(r"-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?")


def check_countdown_answer(question: str, guess: str) -> bool:
    try:
        data = json.loads(question)
        tokens = json.loads(guess)
        if not isinstance(tokens, list) or not 1 <= len(tokens) <= 100:
            return False
        available = Counter(Fraction(str(number)) for number in data["numbers"])
        allowed = {DISPLAY_OPERATORS.get(op, op) for op in data["operators"]}
        expression = []
        for token in tokens:
            if not isinstance(token, str):
                return False
            token = DISPLAY_OPERATORS.get(token, token)
            if token in ("(", ")"):
                pass
            elif token in ("+", "-", "*", "/"):
                if token not in allowed:
                    return False
            elif NUMBER.fullmatch(token):
                number = Fraction(token)
                if available[number] <= 0:
                    return False
                available[number] -= 1
            else:
                return False
            expression.append(token)

        def evaluate(node):
            if isinstance(node, ast.Constant) and type(node.value) in (int, float):
                return Fraction(str(node.value))
            if (
                isinstance(node, ast.UnaryOp)
                and isinstance(node.op, ast.USub)
                and isinstance(node.operand, ast.Constant)
            ):
                return -evaluate(node.operand)
            if isinstance(node, ast.BinOp) and type(node.op) in OPERATIONS:
                return OPERATIONS[type(node.op)](
                    evaluate(node.left), evaluate(node.right)
                )
            raise ValueError("Invalid expression")

        tree = ast.parse(" ".join(expression), mode="eval")
        return evaluate(tree.body) == Fraction(str(data["target"]))
    except (
        ValueError,
        TypeError,
        KeyError,
        SyntaxError,
        ZeroDivisionError,
        OverflowError,
        RecursionError,
    ):
        return False
