from fastapi.testclient import TestClient
from sqlalchemy import text
from test_chat import students as students  # noqa: PLC0414

from app.cram_priority import clean_question, observation, similarity
from app.main import app

BASE = "/api/v1"


def attach(
    owner: TestClient,
    path: str,
    name: str,
    body: str,
    kind: str,
    year: int | None = None,
    *,
    attached: bool = True,
) -> str:
    uid = owner.get(BASE + "/auth/me").json()["id"]
    with app.state.db.begin() as db:
        doc = db.scalar(
            text("""INSERT INTO study_documents(owner_id,name,pages,duration_ms)
                  VALUES(:u,:n,1,0) RETURNING id"""),
            {"u": uid, "n": name},
        )
        db.execute(
            text("INSERT INTO study_document_pages VALUES(:d,1,:body)"),
            {
                "d": doc,
                "body": body,
            },
        )
    if attached:
        assert (
            owner.post(
                path + "/sources",
                json={
                    "document_id": str(doc),
                    "kind": kind,
                    "paper_year": year,
                },
            ).status_code
            == 204
        )
    return str(doc)


def test_question_identity_preserves_task_and_number() -> None:
    one = observation("1. Explain breadth-first search. (5 marks)")
    two = observation("Q2. Explain BFS. (8 marks)")
    three = observation("Q2. Define BFS. (2 marks)")
    calc = observation("Q. 3 Solve recurrence T(n)=2T(n/2)+n.")
    calc_two = observation("Q. 4 Solve recurrence T(n)=3T(n/2)+n.")
    assert one and two and three and calc and calc_two
    assert similarity(one, two)
    assert not similarity(one, three)
    assert not similarity(calc, calc_two)
    left = observation("Convert NFA to DFA")
    right = observation("Convert DFA to NFA")
    assert left and right and not similarity(left, right)
    assert clean_question("Q1 (a) Draw a queue. (5 marks)") == "Draw a queue."


def test_ranked_priority_evidence(students: tuple[TestClient, TestClient]) -> None:
    owner, other = students
    subject = owner.post(
        BASE + "/cram/subjects",
        json={"title": "Algorithms", "syllabus": "BFS\nDFS\nStack\nQueues\nTrees"},
    ).json()
    path = BASE + "/cram/subjects/" + subject["id"]
    old = """Exam 2024
1. Explain breadth-first search. (5 marks)
2. Define stack. (2 marks)
"""
    new = """Exam 2025
1. Explain BFS. (8 marks)
2. Compare BFS with DFS. (10 marks)
"""
    attach(owner, path, "2024.pdf", old, "pyq", 2024)
    # Same question set and same year with a different heading and file name.
    attach(
        owner,
        path,
        "duplicate.pdf",
        old.replace("Exam 2024", "Semester 2024"),
        "pyq",
        2024,
    )
    attach(owner, path, "2025.pdf", new, "pyq", 2025)
    notes = attach(
        owner,
        path,
        "Lecture.pdf",
        "Breadth-first search processes vertices layer by layer with a queue. "
        "Depth-first search explores a branch before backtracking. "
        "A stack follows LIFO.",
        "theory",
    )
    faculty = attach(
        owner, path, "Faculty.pdf", "Important questions\nBFS\nDraw a queue.", "pyq"
    )
    response = owner.post(
        path + "/priorities",
        json={
            "minutes": 40,
            "faculty_document_ids": [faculty],
            "faculty_questions": "Define stack.\nExplain DFS.",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["paper_count"] == 2
    assert body["minutes"] == 40
    assert sum(item["minutes"] for item in body["items"]) == 40
    assert "not a probability or guarantee" in body["summary"]
    repeated = next(item for item in body["items"] if item["paper_count"] == 2)
    assert repeated["faculty"] and repeated["priority"] == "high"
    assert repeated["years"] == [2025, 2024]
    assert "8 stated marks" in repeated["reason"]
    assert any(src["document_id"] == notes for src in repeated["sources"])
    assert any(src["document_id"] == faculty for src in repeated["sources"])
    assert any(
        item["faculty"] and "Define stack" in item["question"] for item in body["items"]
    )
    assert any(item["faculty"] and item["paper_count"] == 0 for item in body["items"])
    assert all(item["minutes"] >= 1 for item in body["items"])
    assert "high" == body["items"][0]["priority"]

    assert other.post(path + "/priorities", json={"minutes": 15}).status_code == 404
    other_subject = other.post(BASE + "/cram/subjects", json={"title": "Other"}).json()
    other_path = BASE + "/cram/subjects/" + other_subject["id"]
    other_doc = attach(other, other_path, "Private.pdf", "Secret question", "theory")
    assert (
        owner.post(
            path + "/priorities",
            json={"minutes": 30, "faculty_document_ids": [other_doc]},
        ).status_code
        == 404
    )
    unattached = attach(
        owner, path, "Other subject.pdf", "Unused material", "theory", attached=False
    )
    assert (
        owner.post(
            path + "/priorities",
            json={"minutes": 30, "faculty_document_ids": [unattached]},
        ).status_code
        == 404
    )
    assert owner.post(path + "/priorities", json={"minutes": 0}).status_code == 422
    minimal = owner.post(path + "/priorities", json={"minutes": 5}).json()
    assert len(minimal["items"]) == 1
    assert minimal["items"][0]["minutes"] == 5


def test_sparse_syllabus_and_tagged_question(
    students: tuple[TestClient, TestClient],
) -> None:
    owner, _ = students
    path = (
        BASE
        + "/cram/subjects/"
        + owner.post(
            BASE + "/cram/subjects",
            json={"title": "Late review", "syllabus": "Hashing\nTrees"},
        ).json()["id"]
    )
    initial = owner.post(path + "/priorities", json={"minutes": 15}).json()
    assert initial["paper_count"] == 0
    assert all(item["priority"] == "review" for item in initial["items"])
    assert "not exam predictions" in initial["summary"]
    doc = attach(owner, path, "Unnumbered.pdf", "Describe hashing", "pyq", 2025)
    assert (
        owner.post(path + "/priorities", json={"minutes": 15}).json()["paper_count"]
        == 0
    )
    assert (
        owner.put(
            path + f"/sources/{doc}/pages/1/question",
            json={
                "question": "Describe hashing",
                "marks": 6,
            },
        ).status_code
        == 204
    )
    ranked = owner.post(path + "/priorities", json={"minutes": 15}).json()
    assert ranked["paper_count"] == 1
    assert ranked["items"][0]["priority"] == "medium"
    assert "sparse" in ranked["summary"]
    assert ranked["items"][0]["sources"][0]["marks"] == 6
