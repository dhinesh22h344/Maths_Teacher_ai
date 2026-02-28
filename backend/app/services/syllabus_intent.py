"""Detect syllabus-related intents in user queries."""

import re

SYLLABUS_LIST_PHRASES = [
    r"\bsyllabus\b",
    r"show\s+(me\s+)?(the\s+)?syllabus",
    r"what\s+topics?\s+(are\s+)?(in\s+)?(the\s+)?syllabus",
    r"list\s+(the\s+)?syllabus",
    r"what(?:'s|\s+is)\s+in\s+(my\s+)?syllabus",
    r"my\s+syllabus",
    r"view\s+syllabus",
    r"display\s+syllabus",
    r"get\s+syllabus",
    r"syllabus\s+content",
    r"full\s+syllabus",
]


def is_syllabus_list_query(text: str) -> bool:
    """Return True if the user wants to see or list the full syllabus."""
    if not text or len(text.strip()) < 2:
        return False
    lower = text.lower().strip()
    for pat in SYLLABUS_LIST_PHRASES:
        if re.search(pat, lower):
            return True
    return False


def is_topic_from_syllabus_query(text: str) -> bool:
    """
    Return True if the user seems to be asking about a specific topic
    from the syllabus (e.g. "what's in trigonometry", "tell me about algebra").
    Used to prioritize syllabus-based answers.
    """
    if not text or len(text.strip()) < 3:
        return False
    lower = text.lower().strip()
    topic_indicators = [
        r"what(?:'s|\s+is)\s+(in|about)\s+",
        r"tell\s+me\s+about\s+",
        r"syllabus\s+(on|about|for)\s+",
        r"(from|in)\s+the\s+syllabus",
        r"(in|about)\s+the\s+\w+\s+chapter",
        # Chapter/unit references: "chapter 2", "unit 3", "what is chapter X about"
        r"chapter\s+\d+",
        r"unit\s+\d+",
        r"what\s+is\s+chapter\s+\d+\s+about",
        r"what\s+about\s+chapter\s+\d+",
        r"explain\s+(the\s+)?(first|second|third|1st|2nd|3rd|chapter|unit)",
        r"what\s+(does|do)\s+(the\s+)?syllabus\s+(say|cover|include)",
        r"syllabus\s+(say|says)\s+about",
        r"help\s+me\s+with\s+",
        r"explain\s+\w+",
        r"what\s+about\s+\w+",
        r"what\s+(is|are)\s+the\s+topics?\s+",
    ]
    for pat in topic_indicators:
        if re.search(pat, lower):
            return True
    return False


def is_syllabus_content_question(text: str) -> bool:
    """
    Return True if the query could be about syllabus content (broader than
    is_topic_from_syllabus_query). Used as fallback when user has syllabus
    and asks something that might reference it (e.g. after viewing the syllabus).
    """
    if not text or len(text.strip()) < 3:
        return False
    lower = text.lower().strip()
    word_indicators = ["chapter", "unit", "topic", "syllabus", "explain"]
    pattern_indicators = [
        r"what\s+(is|about)",
        r"tell\s+me",
        r"help\s+me",
    ]
    if any(w in lower for w in word_indicators):
        return True
    return any(re.search(p, lower) for p in pattern_indicators)
