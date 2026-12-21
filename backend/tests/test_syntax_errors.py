"""COD-24: the error detail the editor squiggle needs, for the most common mistakes"""

from codeweft_core.models import GraphError
from codeweft_core.parser import parse


def only_error(code: str) -> GraphError:
    graph = parse(code)
    assert graph.nodes == [] and graph.edges == []
    assert len(graph.errors) == 1
    return graph.errors[0]


def test_missing_colon() -> None:
    error = only_error("def main()\n    return 1\n")

    assert error.message == "expected ':'"
    # Points just after the `)`, where the colon should go
    assert (error.line, error.column) == (1, 11)
    assert (error.end_line, error.end_column) == (1, 12)


def test_unclosed_bracket() -> None:
    error = only_error("def total(items):\n    return sum(items\n")

    assert error.message == "'(' was never closed"
    # Points at the bracket that was opened, not the end of the file
    assert (error.line, error.column) == (2, 15)


def test_bad_indent() -> None:
    error = only_error("def greet():\nprint('hi')\n")

    assert error.message.startswith("expected an indented block")
    assert (error.line, error.column) == (2, 1)


def test_message_has_no_file_or_line_prefix() -> None:
    error = only_error("x = = 1\n")

    assert error.message == "invalid syntax"
    assert "main.py" not in error.message and "line" not in error.message


def test_drops_detected_at_suffix_for_the_same_line() -> None:
    error = only_error("name = 'abc\n")

    assert error.message == "unterminated string literal"
    assert error.line == 1


def test_keeps_detected_at_the_suffix_for_another_line() -> None:
    error = only_error('text = """abc\n\nmore\n')

    assert error.line == 1
    assert "detected at line" in error.message
