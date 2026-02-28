"""Detect if user query is about mathematics."""
import re

MATH_KEYWORDS = [
    "solve", "equation", "integral", "derivative", "limit", "algebra", "geometry",
    "trigonometry", "calculus", "matrix", "determinant", "factor", "quadratic",
    "polynomial", "logarithm", "exponential", "sin", "cos", "tan", "triangle",
    "angle", "area", "perimeter", "probability", "statistics", "mean", "median",
    "percentage", "fraction", "decimal", "square", "root", "hypotenuse",
    "theorem", "formula", "proof", "graph", "function", "linear", "coordinate",
    "axis", "slope", "intercept", "ratio", "proportion", "cbse", "class 10",
    "maths", "mathematics", "math", "add", "subtract", "multiply", "divide",
    "times", "plus", "minus", "sum", "product", "evaluate", "compute",
]
MATH_PATTERNS = [
    r"\d+\s*[\+\-\*\/\^×÷]\s*\d+",
    r"[\d.]+\s*[\+\-\*\/\^]\s*[\d.]+",
    r"x\s*[=+\-]\s*\d",
    r"[\d.]+\s*%",
    r"\b(solve|find|calculate|simplify|prove|factor|expand|compute|evaluate)\b",
    r"what\s+is\s+[\d\s\+\-\*\/\.\(\)]+",
    r"how\s+much\s+is\s+",
]


FOLLOWUP_KEYWORDS = ["doubt", "hint", "clarify", "explain more", "don't understand", "need help", "stuck", "any doubt", "give hint", "more explanation"]


def is_followup_query(text: str) -> bool:
    """Return True if the query appears to be a follow-up (doubt, hint, etc.) about previous explanation."""
    if not text or len(text.strip()) < 2:
        return False
    lower = text.lower().strip()
    return any(kw in lower for kw in FOLLOWUP_KEYWORDS)


def is_math_query(text: str) -> bool:
    """Return True if the query appears to be about mathematics."""
    if not text or len(text.strip()) < 3:
        return False
    lower = text.lower().strip()
    # Check keywords
    for kw in MATH_KEYWORDS:
        if kw in lower:
            return True
    # Check patterns (equations, operations)
    for pat in MATH_PATTERNS:
        if re.search(pat, lower, re.IGNORECASE):
            return True
    return False
