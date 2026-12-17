"""Idempotent, authored examples. IDs also define a topological order."""

from sqlalchemy import Connection, text

from .core import Settings
from .database import pool

subjects = {
    "AI101": (
        "Artificial Intelligence",
        "From intelligent agents to planning in a constrained world.",
    ),
    "DM101": ("Discrete Mathematics", "A short companion subject on sets and graphs."),
}
modules = {
    "01": "Intelligent Agents",
    "02": "Problem Solving",
    "03": "Knowledge Representation",
    "04": "First-Order Logic",
    "05": "Classical Planning",
    "06": "Sets and graphs",
}
# title, definition, example, terminology, diagram, question, correct, distractor, recall prompt, prerequisites
lessons = {
    "0101": (
        "Agent architecture",
        "An agent observes its environment through sensors and acts through actuators. A policy maps observations to actions.",
        "A robot reads a wall sensor, checks its policy and turns left.",
        "Policy",
        "Sensor|Policy|Actuator",
        "Which component changes the world?",
        "Actuator",
        "Sensor",
        "Sketch the input and output of a thermostat.",
        "",
    ),
    "0102": (
        "PEAS",
        "Describe a task with a performance measure, environment, actuators and sensors.",
        "For a taxi, safety measures performance. Roads form the environment, steering acts and cameras sense.",
        "Performance measure",
        "Road|Camera|Steering",
        "Where does a camera belong?",
        "Sensors",
        "Performance",
        "Write a PEAS description for a vacuum cleaner.",
        "0101",
    ),
    "0103": (
        "Environment types",
        "An environment is partially observable when a percept omits information relevant to action.",
        "A driver cannot see traffic behind a blind corner, even with perfect eyesight.",
        "Observability",
        "World|Partial view|Decision",
        "Which hides relevant state?",
        "Foggy road",
        "Open chessboard",
        "Explain why observability differs from randomness.",
        "0102",
    ),
    "0201": (
        "Breadth-first search (BFS)",
        "Breadth-first search explores by increasing depth. With equal edge costs the first shallowest goal has minimum cost.",
        "From S, discover A and B. Visit both before visiting a child of A.",
        "FIFO queue",
        "S|A, B|C, D",
        "What leaves a FIFO queue first?",
        "Oldest entry",
        "Newest entry",
        "Draw two levels and label the frontier.",
        "0101",
    ),
    "0202": (
        "Depth-first search (DFS)",
        "Depth-first search follows a branch before backtracking. The first solution need not be the shortest.",
        "Explore S, A and its child C before returning to try B.",
        "Stack",
        "S|A|C",
        "What happens at a dead end?",
        "Backtrack",
        "Always restart",
        "Draw a case where a deep path costs more.",
        "0201",
    ),
    "0203": (
        "Uniform Cost Search",
        "Uniform cost search expands the lowest cumulative cost first. With positive step costs, test the goal when it leaves the priority queue.",
        "A direct trip costs 8. Two legs costing 2 and 3 together cost 5, so the detour wins.",
        "Path cost g",
        "Start|2 + 3|5",
        "Which path is expanded first?",
        "Cost 4",
        "Cost 6",
        "Contrast number of edges with total cost.",
        "0201",
    ),
    "0204": (
        "A* search",
        "A* ranks candidates by f = g + h. The estimate h is admissible when it never exceeds the true remaining cost.",
        "A path costs 4 so far and its estimate is 3. Its priority score is 7.",
        "Heuristic",
        "g = 4|h = 3|f = 7",
        "Which estimate never overstates a remaining cost of 5?",
        "4",
        "6",
        "Compare A* with uniform cost search when h is zero.",
        "0203",
    ),
    "0301": (
        "Propositional logic",
        "A proposition has a truth value. A conjunction is true only when both operands are true.",
        "If P means sunny and Q means warm, a cold sunny day makes P AND Q false.",
        "Conjunction",
        "True|AND False|False",
        "What is true AND true?",
        "True",
        "False",
        "Make a four-row truth table for conjunction.",
        "0101",
    ),
    "0302": (
        "Knowledge bases",
        "A knowledge base stores assertions and rules. A consequence follows when the premises and rule justify it.",
        "Given Rain and Rain implies Wet, infer Wet. Wet alone does not imply Rain.",
        "Entailment",
        "Rain|Rain implies Wet|Wet",
        "Does Wet alone prove Rain here?",
        "No",
        "Yes",
        "Write a different rule that could also explain Wet.",
        "0301",
    ),
    "0401": (
        "Predicates",
        "A predicate describes a property or relation whose arguments can be objects or variables.",
        "Enrolled(Ari, AI) relates a student to a subject.",
        "Arity",
        "Ari|Enrolled|AI",
        "How many arguments does Enrolled take here?",
        "Two",
        "One",
        "Write a predicate for a prerequisite.",
        "0302",
    ),
    "0402": (
        "Quantifiers",
        "Universal quantification covers every object in a domain. Existential quantification requires a witness.",
        "One red apple establishes that some apple is red. It cannot establish that all are red.",
        "Witness",
        "One apple|Red|Some red",
        "Which needs only one witness?",
        "Existential",
        "Universal",
        "Negate the claim that every apple is red.",
        "0401",
    ),
    "0403": (
        "Unification and inference",
        "Unification finds substitutions making expressions identical. A matching fact can then support a rule application.",
        "Match Reads(x) with Reads(Ari). With Reads(x) implies Learns(x), conclude Learns(Ari).",
        "Substitution",
        "Reads(x)|x = Ari|Reads(Ari)",
        "Which value binds x?",
        "Ari",
        "Reads",
        "Explain why Reads(Ari) cannot match Runs(x).",
        "0402",
    ),
    "0501": (
        "States and goals",
        "A state describes the current world. A goal specifies conditions a successful final state must meet.",
        "A parcel starts at the depot. Its goal is to be at the library.",
        "Goal condition",
        "Depot|Move|Library",
        "Which describes the goal?",
        "At library",
        "At depot",
        "Name a state feature irrelevant to the parcel goal.",
        "0401",
    ),
    "0502": (
        "Actions and constraints",
        "An action requires preconditions and changes state through effects. Constraints restrict feasible actions.",
        "Borrowing a book requires a valid card and makes the book checked out.",
        "Precondition",
        "Valid card|Borrow|Checked out",
        "Which must hold before borrowing?",
        "Valid card",
        "Checked out",
        "Add a closing-time constraint.",
        "0501",
    ),
    "0503": (
        "Classical planning",
        "A classical plan orders actions so that each is applicable and the final state satisfies the goal.",
        "To read a library book at home, obtain a card, borrow the book and take it home.",
        "Feasibility",
        "Get card|Borrow|Take home",
        "Which sequence respects the card requirement?",
        "Card then loan",
        "Loan then card",
        "Give a reason a feasible plan might still be costly.",
        "0502",
    ),
    "0601": (
        "Sets and membership",
        "A set collects distinct elements. Repeating an element does not change its size.",
        "The set containing 2, 2 and 3 has only two distinct members.",
        "Cardinality",
        "2, 2, 3|Distinct|2, 3",
        "How many members are in {1,1}?",
        "One",
        "Two",
        "List the union of {1,2} and {2,3}.",
        "",
    ),
    "0602": (
        "Graph paths",
        "A graph has a set of vertices and a set of edges. A path links adjacent vertices.",
        "With edges AB and BC, A to B to C uses two edges.",
        "Vertex",
        "A|B|C",
        "What is the length in edges?",
        "Two",
        "Three",
        "Draw another path with three edges.",
        "0601",
    ),
}


def seed(db: Connection) -> None:
    db.execute(
        text(
            "INSERT INTO institutions(id,name) VALUES('demo','Synthetic Institute') ON CONFLICT DO NOTHING"
        )
    )
    db.execute(
        text("""INSERT INTO courses(id,institution_id,scheme,degree,branch,semester,title,version,synthetic)
    VALUES('eng','demo','Demo 1','BEng','Computing',5,'Engineering foundations',1,true) ON CONFLICT DO NOTHING""")
    )
    for key, (name, desc) in subjects.items():
        db.execute(
            text(
                "INSERT INTO subjects(id,course_id,title,description) VALUES(:id,'eng',:name,:desc) ON CONFLICT DO NOTHING"
            ),
            {"id": key, "name": name, "desc": desc},
        )
    for key, title in modules.items():
        db.execute(
            text(
                "INSERT INTO modules(id,subject_id,title,position) VALUES(:id,:subject,:title,:p) ON CONFLICT DO NOTHING"
            ),
            {
                "id": key,
                "subject": "DM101" if key == "06" else "AI101",
                "title": title,
                "p": int(key),
            },
        )
    for key, (
        title,
        definition,
        example,
        term,
        diagram,
        question,
        right,
        wrong,
        prompt,
        parent,
    ) in lessons.items():
        answer = int(key) % 2
        db.execute(
            text("""INSERT INTO topics(id,module_id,title,position,definition,example,term,diagram,question,choices,answer)
        VALUES(:id,:m,:title,:p,:definition,:example,:term,:diagram,:question,:choices,:answer) ON CONFLICT DO NOTHING"""),
            {
                "id": key,
                "m": key[:2],
                "title": title,
                "p": int(key),
                "definition": definition,
                "example": example,
                "term": term,
                "diagram": diagram.split("|"),
                "question": question,
                "choices": [wrong, right] if answer else [right, wrong],
                "answer": answer,
            },
        )
        db.execute(
            text(
                "INSERT INTO resources(id,topic_id,title,body,approved) VALUES(:id,:t,:title,:body,true) ON CONFLICT DO NOTHING"
            ),
            {
                "id": "r" + key,
                "t": key,
                "title": term + " · recall card",
                "body": prompt,
            },
        )
        if parent:
            db.execute(
                text(
                    "INSERT INTO topic_edges(source,target) VALUES(:parent,:key) ON CONFLICT DO NOTHING"
                ),
                {"parent": parent, "key": key},
            )


if __name__ == "__main__":
    engine = pool(Settings())
    if engine is None:
        raise SystemExit("Configure DATABASE_URL")
    with engine.begin() as connection:
        seed(connection)
    engine.dispose()
