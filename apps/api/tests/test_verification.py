from collections import Counter

from app.verification import cases


def test_local_verification_register() -> None:
    results = cases().cases
    assert len(results) == 90
    assert Counter(r.category for r in results if r.status == "pass") == {
        "Search": 12,
        "Logic": 10,
        "Planning": 10,
    }
    assert not any(r.status == "fail" for r in results)
    assert all(
        r.actual is None and r.duration_us is None
        for r in results
        if r.status != "pass"
    )
