import re
from itertools import product

from pydantic import BaseModel


class Proof(BaseModel):
    conclusion: str
    rule: str
    premises: list[str] = []
    bindings: dict[str, str] = {}


class Inference(BaseModel):
    status: str
    steps: list[Proof]
    answers: list[str] = []


def atom(s: str) -> list[str]:
    m = re.fullmatch(
        r"(!?[A-Z]\w{0,30})\(([A-Za-z]\w{0,30}(?:,[A-Za-z]\w{0,30}){0,5})\)",
        re.sub(r"\s*,\s*", ",", s.strip()),
        re.ASCII,
    )
    if not m:
        raise ValueError("Use Predicate(Anu,x) with 1–6 simple terms")
    return [m[1], *m[2].split(",")]


def render(a: list[str], env: dict[str, str]) -> str:
    return a[0] + "(" + ",".join(env.get(x, x) for x in a[1:]) + ")"


def unify(left: str, right: str) -> Inference:
    a, b = atom(left), atom(right)
    env: dict[str, str] = {}
    steps: list[Proof] = []
    if a[0] != b[0] or len(a) != len(b):
        return Inference(status="predicate or arity mismatch", steps=[])
    for x, y in zip(a[1:], b[1:], strict=True):
        x, y = env.get(x, x), env.get(y, y)
        if x != y:
            if x[0].isupper():
                x, y = y, x
            if x[0].isupper():
                return Inference(
                    status="conflict",
                    steps=[*steps, Proof(conclusion=x + " ≠ " + y, rule="conflict")],
                )
            env = {k: y if v == x else v for k, v in env.items()}
            env[x] = y
        steps.append(Proof(conclusion=x + " = " + y, rule="match", bindings=env.copy()))
    return Inference(status="unified", steps=steps, answers=[render(a, env)])


class Limit(Exception):
    pass


def infer(
    facts: str, rules: str, query: str, backward: bool, limit: int = 500
) -> Inference:
    arity: dict[str, int] = {}
    domain: set[str] = set()

    def parse(s: str) -> list[str]:
        a = atom(s)
        name = a[0].lstrip("!")
        if arity.setdefault(name, len(a)) != len(a):
            raise ValueError("Arity mismatch for " + name)
        domain.update(x for x in a[1:] if x[0].isupper())
        return a

    def variables(a: list[str]) -> set[str]:
        return {x for x in a[1:] if x[0].islower()}

    q = parse(query)
    known: set[str] = set()
    steps: list[Proof] = []
    for line in facts.strip().splitlines():
        a = parse(line)
        if variables(a):
            raise ValueError("Facts must be ground")
        f = render(a, {})
        if f not in known:
            steps.append(Proof(conclusion=f, rule="fact"))
            known.add(f)
    templates = []
    for line in rules.strip().splitlines():
        parts = line.replace("->", "→").split("→")
        if len(parts) != 2:
            raise ValueError("Use one arrow per rule")
        body = [parse(v) for v in parts[0].replace("∧", "&").split("&")]
        head = parse(parts[1])
        vs = set().union(*(variables(v) for v in body))
        if not variables(head) <= vs or len(vs) > 5 or len(body) > 6:
            raise ValueError(
                "Use at most five variables and bind every conclusion variable in the premises"
            )
        templates.append((head, body, sorted(vs)))
    if len(known) > 100 or len(templates) > 40:
        raise ValueError("Use at most 100 facts and 40 rules")

    def bindings(names: list[str]) -> list[dict[str, str]]:
        if len(domain) ** len(names) > 1000:
            raise Limit
        return [
            dict(zip(names, v, strict=True))
            for v in product(sorted(domain), repeat=len(names))
        ]

    indexed: dict[str, list[Proof]] = {}
    count = 0

    def add(step: Proof) -> None:
        if len(steps) >= limit:
            raise Limit
        steps.append(step)

    def prove(goal: str, path: list[str]) -> bool:
        nonlocal count
        if goal in known:
            return True
        if goal in path:
            return False
        if len(path) > 40:
            raise Limit
        for rule in indexed.get(goal, []):
            count += 1
            add(rule.model_copy(update={"rule": "try " + rule.rule}))
            if all(prove(p, [*path, goal]) for p in rule.premises):
                known.add(goal)
                add(rule)
                return True
            add(Proof(conclusion=goal, rule="backtrack"))
        return False

    try:
        for i, (head, body, names) in enumerate(templates, 1):
            for env in bindings(names):
                count += 1
                if count > 1500:
                    raise Limit
                goal = render(head, env)
                indexed.setdefault(goal, []).append(
                    Proof(
                        conclusion=goal,
                        rule=f"R{i}",
                        premises=[render(v, env) for v in body],
                        bindings=env,
                    )
                )
        if not backward:
            changed = True
            while changed:
                changed = False
                for goal, candidates in indexed.items():
                    if goal in known:
                        continue
                    for rule in candidates:
                        count += 1
                        if count > 50000:
                            raise Limit
                        if all(v in known for v in rule.premises):
                            known.add(goal)
                            add(rule)
                            changed = True
                            break
        targets = [render(q, env) for env in bindings(sorted(variables(q)))]

        def opposite(s: str) -> str:
            return s[1:] if s.startswith("!") else "!" + s

        if backward:
            for goal in targets:
                prove(goal, [])
                prove(opposite(goal), [])
        answers = [v for v in targets if v in known]
        neg = bool(targets) and all(opposite(v) in known for v in targets)
        status = (
            "inconsistent evidence"
            if any(opposite(v) in known for v in answers)
            else "entailed"
            if answers
            else "explicitly contradicted"
            if neg and not variables(q)
            else "unknown"
        )
        return Inference(status=status, answers=answers, steps=steps)
    except Limit:
        return Inference(status="execution limit reached", steps=steps)
