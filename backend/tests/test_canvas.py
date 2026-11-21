"""Tests for canvas validation and answer checking."""

import json

import pytest

from app.puzzle import check_answer
from app.puzzle_validation import validate_puzzle

pytestmark = pytest.mark.unit

RECT = {"type": "rect", "x": 10, "y": 10, "w": 100, "h": 50, "fill": "#f00", "stroke": "#000000"}


def _question(**overrides) -> str:
    return json.dumps({"prompt": "What?", "shapes": [RECT], **overrides})


def test_valid_with_every_shape_type():
    shapes = [
        RECT,
        {"type": "ellipse", "cx": 50, "cy": 50, "rx": 20, "ry": 10, "fill": "none"},
        {"type": "line", "x1": 0, "y1": 0, "x2": 10, "y2": 10, "arrow": True},
        {"type": "path", "points": [[0, 0], [5, 5.5]], "strokeWidth": 3},
        {"type": "text", "x": 5, "y": 5, "text": "?", "size": 24},
    ]
    validate_puzzle("canvas", _question(shapes=shapes, background="#eee"), "cat")


@pytest.mark.parametrize(
    "shapes, message",
    [
        ([], "1–200 shapes"),
        ([RECT] * 201, "1–200 shapes"),
        ([{"type": "star"}], "shape 1 has an unknown type"),
        (["rect"], "unknown type"),
        ([{**RECT, "w": "wide"}], "invalid coordinates"),
        ([{**RECT, "x": 99999}], "invalid coordinates"),
        ([{**RECT, "x": True}], "invalid coordinates"),
        ([{**RECT, "fill": 'red" onload="x'}], "fill must be"),
        ([{**RECT, "stroke": "red"}], "stroke must be"),
        ([{**RECT, "strokeWidth": 99}], "strokeWidth"),
        ([{"type": "path", "points": [[0, 0]]}], "2–2000"),
        ([{"type": "path", "points": [[0, 0], [1]]}], "2–2000"),
        ([{"type": "text", "x": 0, "y": 0, "size": 10, "text": ""}], "1–100 characters"),
    ],
)
def test_bad_shapes_rejected(shapes, message):
    with pytest.raises(ValueError, match=message):
        validate_puzzle("canvas", _question(shapes=shapes), "cat")


def test_bad_background_rejected():
    with pytest.raises(ValueError, match="background"):
        validate_puzzle("canvas", _question(background="blue"), "cat")


def test_oversized_scene_rejected():
    with pytest.raises(ValueError, match="too large"):
        validate_puzzle("canvas", _question(prompt="x" * 60_000), "cat")


def test_empty_answer_rejected():
    with pytest.raises(ValueError, match="answer must not be empty"):
        validate_puzzle("canvas", _question(), "  ")


def test_missing_fields_rejected():
    with pytest.raises(ValueError, match="shapes"):
        validate_puzzle("canvas", json.dumps({"prompt": "x"}), "cat")


def test_alternatives_and_case():
    assert check_answer("A House", "house|a house|home")
    assert check_answer("home", "house|a house|home")
    assert not check_answer("shed", "house|a house|home")
