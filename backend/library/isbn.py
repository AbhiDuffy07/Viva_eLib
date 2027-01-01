"""ISBNs: the number on the back of a book. Every one ends in a digit that checks the others."""

import re


def clean(text):
    """'978-0-14-143951-8' -> '9780141439518'. Anything that is not a real ISBN becomes ''."""
    digits = re.sub(r"[\s-]", "", str(text or "")).upper()
    if re.fullmatch(r"\d{9}[\dX]", digits):
        total = sum((10 - i) * (10 if d == "X" else int(d)) for i, d in enumerate(digits))
        return digits if total % 11 == 0 else ""
    if re.fullmatch(r"97[89]\d{10}", digits):
        total = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(digits))
        return digits if total % 10 == 0 else ""
    return ""
