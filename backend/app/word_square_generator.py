"""Bounded word-square search using a cached prefix index of familiar words."""

import random
import re
from functools import lru_cache
from time import monotonic

from wordfreq import top_n_list, zipf_frequency

from .word_ladder_v2 import is_dictionary_word


@lru_cache(maxsize=4)
def _vocabulary(size: int) -> tuple[dict[str, tuple[str, ...]], dict[str, float]]:
    # A stricter vocabulary than answer validation: rare words, punctuation and
    # non-ASCII entries tend to make poor puzzle material. Editors still review.
    scores = {
        word.upper(): zipf_frequency(word, "en")
        for word in top_n_list("en", 100_000)
        if len(word) == size
        and re.fullmatch(r"[a-z]+", word)
        and zipf_frequency(word, "en") >= 3.0
    }
    prefixes: dict[str, list[str]] = {}
    for word in sorted(scores, key=lambda w: (-scores[w], w)):
        for length in range(size + 1):
            prefixes.setdefault(word[:length], []).append(word)
    return {prefix: tuple(words) for prefix, words in prefixes.items()}, scores


def generate_word_squares(
    size: int,
    starting_word: str = "",
    rows: list[str] | None = None,
    limit: int = 5,
    *,
    max_visits: int = 100_000,
    timeout: float = 2.0,
) -> dict:
    """Return candidate row lists, never repeating a word within a square.

    Existing rows may be blank, partial prefixes, or complete words. A bounded
    search is not proof of impossibility; report truncation separately.
    """
    if size not in range(3, 7) or not 1 <= limit <= 10:
        raise ValueError("Choose size 3–6 and between 1 and 10 candidates")
    constraints = [word.strip().upper() for word in (rows or [])]
    if len(constraints) > size:
        raise ValueError("Too many existing rows")
    constraints += [""] * (size - len(constraints))
    starting_word = starting_word.strip().upper()
    for word in [*constraints, starting_word]:
        if word and (len(word) > size or not re.fullmatch(r"[A-Z]+", word)):
            raise ValueError(f"Words must contain at most {size} letters A–Z")
        if len(word) == size and not is_dictionary_word(word.lower()):
            raise ValueError(f"Not a dictionary word: {word}")
    if starting_word:
        if len(starting_word) != size:
            raise ValueError(f"Starting word must have {size} letters")
        if not starting_word.startswith(constraints[0]):
            raise ValueError("Starting word conflicts with the existing first row")
        constraints[0] = starting_word

    index, scores = _vocabulary(size)
    # Explicitly requested dictionary words may be rarer than our default pool.
    fixed = {word for word in constraints if len(word) == size}
    for word in fixed:
        scores = {**scores, word: zipf_frequency(word.lower(), "en")}
    deadline = monotonic() + timeout
    visits = 0
    truncated = False
    found: list[list[str]] = []
    rng = random.Random()

    def search(square: list[str]) -> None:
        nonlocal visits, truncated
        if len(found) >= limit or truncated:
            return
        r = len(square)
        if r == size:
            found.append(square.copy())
            return
        prefix = "".join(word[r] for word in square)
        required = constraints[r]
        if not (prefix.startswith(required) or required.startswith(prefix)):
            return
        prefix = max((prefix, required), key=len)
        if len(required) == size:
            candidates = [required]
        else:
            candidates = list(index.get(prefix, ()))
            # Prefer common words, but vary the search so Regenerate is useful.
            candidates.sort(
                key=lambda word: scores[word] + rng.uniform(-0.75, 0.75), reverse=True
            )
        found_before = len(found)
        for word in candidates:
            if visits >= max_visits or monotonic() >= deadline:
                truncated = True
                return
            visits += 1
            if word in square:
                continue
            square.append(word)
            # Check future row prefixes immediately, rather than following dead branches.
            viable = True
            for future in range(r + 1, size):
                forced = "".join(row[future] for row in square)
                wanted = constraints[future]
                if not (forced.startswith(wanted) or wanted.startswith(forced)):
                    viable = False
                    break
                lookup = max((forced, wanted), key=len)
                if not index.get(lookup) and not (
                    len(wanted) == size and wanted.startswith(forced)
                ):
                    viable = False
                    break
            if viable:
                search(square)
            square.pop()
            if len(found) >= limit or truncated:
                return
            # Without a requested first row, offer different openings rather
            # than five nearly identical variants of the same square.
            if r >= 1 and not constraints[0] and len(found) > found_before:
                return

    search([])
    found.sort(
        key=lambda square: (
            min(scores[w] for w in square),
            sum(scores[w] for w in square),
        ),
        reverse=True,
    )
    return {"candidates": found, "truncated": truncated}
