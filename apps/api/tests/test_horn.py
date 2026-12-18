import pytest

from app.engines.horn import infer, unify


@pytest.mark.parametrize("back", [True, False])
@pytest.mark.parametrize(
    "facts,status",
    [
        ("", "unknown"),
        ("!C(A)", "explicitly contradicted"),
        ("A(A)", "entailed"),
        ("A(A)\n!C(A)", "inconsistent evidence"),
        ("B(B)", "unknown"),
    ],
)
def test_chain(facts: str, status: str, back: bool) -> None:
    assert (
        infer(facts, "B(x)→C(x)\nC(x)→B(x)\nA(x)→B(x)", "C(A)", back).status == status
    )


@pytest.mark.parametrize("back", [True, False])
def test_recursive(back: bool) -> None:
    f = "P(A,B)\nP(A,B)\nP(B,C)"
    r = "P(x,y)&P(y,z)→P(x,z)"
    assert infer(f, r, "P(A,x)", back).answers == ["P(A,B)", "P(A,C)"]
    assert "limit" in infer(f, r, "P(A,C)", back, 2).status


def test_unify() -> None:
    assert unify("Knows(x,AI)", "Knows(Anu,AI)").steps[-1].bindings == {"x": "Anu"}
    assert unify("Likes(x,x)", "Likes(AI,Math)").status == "conflict"
    assert unify("A(x,y)", "A(y,C)").answers == ["A(C,C)"]
    assert "mismatch" in unify("A(x)", "B(x)").status


@pytest.mark.parametrize(
    "f,r", [("P(x)", ""), ("P(A,B)", ""), ("", "P(x)→B(y)"), ("P(F(x))", "")]
)
def test_invalid(f: str, r: str) -> None:
    with pytest.raises(ValueError):
        infer(f, r, "P(A)", False)
