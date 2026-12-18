import re
from itertools import product

from pydantic import BaseModel

ops = ["↔", "→", "∨", "⊕", "∧", "¬"]
symbols = dict(
    zip(["BICONDITIONAL", "IMPLIES", "OR", "XOR", "AND", "NOT"], ops, strict=True)
)


class Table(BaseModel):
    variables: list[str]
    rows: list[dict[str, bool]]
    roots: list[str]
    tree: dict[str, list[str]]
    classification: str
    equivalent: bool
    entails: bool


def truth(expr: str, other: str) -> Table:
    tree: dict[str, list[str]] = {}
    names: set[str] = set()

    def parse(s: str) -> str:
        tokens = []
        for m in re.finditer(r"[a-zA-Z][a-zA-Z0-9_]*|\S", s):
            tokens.append((symbols.get(m[0].upper(), m[0]), m.start() + 1))
        if len(tokens) > 64:
            raise ValueError("Maximum 64 tokens")
        tokens.append(("", len(s) + 1))
        i = 0

        def read(level: int) -> str:
            nonlocal i
            tok, pos = tokens[i]
            i += 1
            if tok == "(":
                left = read(0)
                if tokens[i][0] != ")":
                    raise ValueError(f"Missing ) at {tokens[i][1]}")
                i += 1
            elif tok == "¬":
                a = read(5)
                left = "¬" + a
                tree[left] = [tok, a]
            elif tok and tok[0].isascii() and tok[0].isalpha():
                names.add(tok)
                left = tok
            else:
                raise ValueError(f"Expected variable at {pos}")
            while tokens[i][0] in ops[:5] and (p := ops.index(tokens[i][0])) >= level:
                i += 1
                right = read(p + int(p != 1))
                key = f"({left}{ops[p]}{right})"
                tree[key] = [ops[p], left, right]
                left = key
            return left

        root = read(0)
        if tokens[i][0]:
            raise ValueError(f"Unexpected token at {tokens[i][1]}")
        return root

    x, y = parse(expr), parse(other or expr)
    if len(names) > 8:
        raise ValueError("Maximum 8 variables")
    vs = sorted(names)
    rows = []
    for values in product([False, True], repeat=len(vs)):
        r = dict(zip(vs, values, strict=True))
        for k, args in tree.items():
            a = r[args[1]]
            b = r[args[-1]]
            r[k] = [a == b, not a or b, a or b, a != b, a and b, not a][
                ops.index(args[0])
            ]
        rows.append(r)
    return Table(
        variables=vs,
        rows=rows,
        roots=[x, y],
        tree=tree,
        classification="tautology"
        if all(r[x] for r in rows)
        else "contingency"
        if any(r[x] for r in rows)
        else "contradiction",
        equivalent=all(r[x] == r[y] for r in rows),
        entails=all(not r[x] or r[y] for r in rows),
    )
