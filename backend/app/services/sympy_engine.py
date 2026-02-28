"""Use SymPy for deterministic math calculations."""
import re
from sympy import symbols, sympify, solve, diff, integrate, simplify

# Commonly used symbols
x, y, z, n, a, b, c = symbols("x y z n a b c")


def _normalize_math_input(s: str) -> str:
    """Convert LaTeX and typed math to SymPy-friendly form."""
    s = s.strip()
    # Extract LaTeX from $...$ or $$...$$
    for delim in (r"\$\$([\s\S]*?)\$\$", r"\$([^$\n]+)\$"):
        m = re.search(delim, s)
        if m:
            s = m.group(1).strip()
    # LaTeX -> SymPy
    s = s.replace("^", "**").replace("×", "*").replace("÷", "/")
    s = s.replace(r"\times", "*").replace(r"\cdot", "*").replace(r"\div", "/")
    s = s.replace(r"\pi", "pi").replace("π", "pi")
    s = s.replace(r"\infty", "oo").replace("∞", "oo")
    s = s.replace(r"\leq", "<=").replace(r"\geq", ">=").replace(r"\neq", "!=")
    s = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"(\1)/(\2)", s)
    s = re.sub(r"\\sqrt\{([^{}]+)\}", r"sqrt(\1)", s)
    s = re.sub(r"\\sqrt\[([^\]]+)\]\{([^{}]+)\}", r"(\2)**(1/(\1))", s)
    s = re.sub(r"\\(sin|cos|tan|log|ln|exp)\b", lambda m: m.group(1).lower(), s)
    return s

# Attempt symbolic solving; return None if not applicable
def try_solve(expr_str: str) -> str | None:
    try:
        expr_str = _normalize_math_input(expr_str)
        lhs, rhs = "0", "0"
        if "=" in expr_str:
            parts = expr_str.split("=", 1)
            lhs, rhs = parts[0].strip(), parts[1].strip()
        else:
            lhs = expr_str
        eq = sympify(lhs) - sympify(rhs)
        sol = solve(eq, x)
        if sol:
            return str(sol[0]) if len(sol) == 1 else str(sol)
    except Exception:
        pass
    return None


def try_derive(expr_str: str) -> str | None:
    try:
        expr_str = _normalize_math_input(expr_str)
        expr = sympify(expr_str)
        return str(diff(expr, x))
    except Exception:
        pass
    return None


def try_integrate(expr_str: str) -> str | None:
    try:
        expr_str = _normalize_math_input(expr_str)
        expr = sympify(expr_str)
        return str(integrate(expr, x))
    except Exception:
        pass
    return None


def try_simplify(expr_str: str) -> str | None:
    try:
        expr_str = _normalize_math_input(expr_str)
        expr = sympify(expr_str)
        return str(simplify(expr))
    except Exception:
        pass
    return None


def try_evaluate(expr_str: str) -> str | None:
    """Evaluate simple arithmetic expressions like '2+2', '10*5', '15/3'."""
    try:
        expr_str = _normalize_math_input(expr_str)
        expr = sympify(expr_str)
        return str(simplify(expr))
    except Exception:
        pass
    return None


def _extract_math_expression(query: str) -> str:
    """Extract numeric/expression part from natural language like 'what is 2+2'."""
    q = query.strip()
    # Prefer LaTeX from $...$ or $$...$$
    for pat in (r"\$\$([\s\S]*?)\$\$", r"\$([^$\n]+)\$"):
        m = re.search(pat, q)
        if m:
            return m.group(1).strip()
    lower = q.lower()
    for prefix in ("what is", "what's", "how much is", "calculate", "compute", "evaluate"):
        if prefix in lower:
            idx = lower.find(prefix) + len(prefix)
            return q[idx:].strip()
    return q


def get_sympy_error_hint(query: str, intent: str) -> str | None:
    """Return a helpful hint when SymPy fails to parse."""
    lower = query.lower().strip()
    hints = []
    if "=" in query and ("solve" in lower or "find" in lower or "root" in lower):
        hints.append("Try: 'solve x^2 - 5x + 6 = 0' or 'solve 2x + 5 = 15'")
    elif "derivative" in lower or "differentiate" in lower:
        hints.append("Try: 'differentiate x^2' or 'derivative of x^3'")
    elif "integral" in lower or "integrate" in lower:
        hints.append("Try: 'integrate x^2' or 'integral of 2x'")
    elif "simplify" in lower:
        hints.append("Try: 'simplify (x+1)^2' or 'simplify 2x + 3x'")
    else:
        hints.append("Try: 'what is 2+2' or 'solve x^2 - 4 = 0'")
    return "I couldn't parse that. " + hints[0] + " Make sure to use * for multiply and ^ for power."


def get_sympy_result(query: str) -> str | None:
    """Try to compute a result using SymPy. Returns None if not applicable."""
    lower = query.lower()
    expr = _extract_math_expression(query)
    # Solve equation
    if "solve" in lower or "=" in query:
        result = try_solve(query)
        if result:
            return result
    # Derivative
    if "derivative" in lower or "differentiate" in lower or "d/dx" in lower:
        return try_derive(query)
    # Integrate
    if "integral" in lower or "integrate" in lower or "∫" in query:
        return try_integrate(query)
    # Simplify
    if "simplify" in lower:
        return try_simplify(query)
    # Simple arithmetic (e.g. "2+2", "what is 10*5")
    result = try_evaluate(expr)
    if result:
        return result
    # Generic try solve (e.g. "2x + 5 = 15")
    return try_solve(query)
