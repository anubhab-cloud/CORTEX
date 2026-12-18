import pytest

from app.engines.logic import truth


@pytest.mark.parametrize(
    "a,b",
    [
        ("P implies Q", "¬P ∨ Q"),
        ("NOT P AND Q", "(¬P)∧Q"),
        ("P OR Q AND R", "P∨(Q∧R)"),
        ("P XOR Q", "¬(P↔Q)"),
        ("P biconditional Q", "(P→Q)∧(Q→P)"),
        ("P→Q→R", "P→(Q→R)"),
        ("¬(P∨Q)", "¬P∧¬Q"),
        ("¬¬P", "P"),
        ("P⊕Q∧R", "P⊕(Q∧R)"),
    ],
)
def test_equal(a: str, b: str) -> None:
    assert truth(a, b).equivalent


@pytest.mark.parametrize(
    "q",
    [
        "",
        "(P",
        "P)",
        "P Q",
        "P + Q",
        "NOT",
        "P→",
        "P AND OR Q",
        "¬" * 65 + "P",
        "∧".join("ABCDEFGHI"),
    ],
)
def test_bad(q: str) -> None:
    with pytest.raises(ValueError):
        truth(q, "")


def test_classify() -> None:
    assert truth("P∨¬P", "").classification == "tautology"
    assert truth("P∧¬P", "").classification == "contradiction"
    assert truth("(P→Q)∧P", "Q").entails
    assert not truth("P→Q", "Q").entails
