import pytest

from app.engines.robot import World, simulate


@pytest.mark.parametrize("i", range(9))
def test_moves(i: int) -> None:
    w = World(size=3, walls=[], dirt=[i])
    t = simulate(w, True)
    assert (
        t.reason == "complete"
        and t.cost == i % 3 + i // 3
        and t.moves[-1].action == "Clean"
    )
    assert simulate(w, True) == t
    assert "map" not in simulate(w, False).moves[0].percept


def test_wall() -> None:
    assert simulate(World(walls=[1, 4], dirt=[2]), True).reason == "unreachable"
    with pytest.raises(ValueError):
        simulate(World(walls=[0]), False)
