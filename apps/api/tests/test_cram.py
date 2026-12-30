from fastapi.testclient import TestClient
from sqlalchemy import text
from test_chat import students as students  # noqa: PLC0414 - re-export the pytest fixture

from app.cram import excerpts
from app.main import app


def test_numbered_questions() -> None:
    assert excerpts(
        "Cover\n1. Explain BFS. (5 marks)\n\n2) Compare queues.", "pyq"
    ) == [
        "1. Explain BFS. (5 marks)",
        "2) Compare queues.",
    ]


def test_private_exam_flow(students: tuple[TestClient, TestClient]) -> None:
    owner, other = students
    base = "/api/v1"
    subjects = base + "/cram/subjects"
    subject = owner.post(subjects, json={"title": "Algorithms", "syllabus": "BFS\nDFS"})
    assert subject.status_code == 201
    sid = subject.json()["id"]
    path = f"{subjects}/{sid}"
    uid = owner.get(base + "/auth/me").json()["id"]
    with app.state.db.begin() as db:
        for kind, body in [
            (
                "theory",
                "BFS uses a queue to visit nodes in level order. BFS processes one frontier level before the next.",
            ),
            ("pyq", "1. Explain BFS and its queue. (5 marks)\n2. Define recursion."),
        ]:
            doc = db.scalar(
                text("""INSERT INTO study_documents(owner_id,name,pages,duration_ms)
                    VALUES(:u,:name,1,0) RETURNING id"""),
                {"u": uid, "name": kind + ".pdf"},
            )
            db.execute(
                text("INSERT INTO study_document_pages VALUES(:d,1,:b)"),
                {"d": doc, "b": body},
            )
    assert other.get(subjects).json() == []
    assert other.get(path + "/sources").status_code == 404
    other_path = (
        subjects + "/" + other.post(subjects, json={"title": "Own"}).json()["id"]
    )
    for document in owner.get(base + "/documents").json():
        kind = document["name"].split(".")[0]
        data = {"document_id": document["id"], "kind": kind, "paper_year": 2025}
        assert other.post(other_path + "/sources", json=data).status_code == 404
        assert owner.post(path + "/sources", json=data).status_code == 204
    assert other.post(path + "/study", json={"topic": "BFS"}).status_code == 404
    result = owner.post(path + "/study", json={"topic": "BFS"}).json()
    assert len(result["theory"]) == len(result["questions"]) == 1
    assert result["questions"][0]["marks"] == 5
    assert result["questions"][0]["paper_year"] == 2025
    paper_id = result["questions"][0]["document_id"]
    tag = path + f"/sources/{paper_id}/pages/1/question"
    manual = {"question": "Describe the BFS frontier", "marks": 8}
    assert other.put(tag, json=manual).status_code == 404
    assert owner.put(tag, json=manual).status_code == 204
    assert any(
        row["marks"] == 8
        for row in owner.post(path + "/study", json={"topic": "BFS"}).json()[
            "questions"
        ]
    )
    practice = path + "/practice/" + result["practice"]["id"]
    assert (
        owner.post(path + "/study", json={"topic": "BFS"}).json()["practice"]
        == result["practice"]
    )
    assert other.post(practice, json={"answer": "BFS"}).status_code == 404
    assert not owner.post(practice, json={"answer": "wrong"}).json()["correct"]
    assert not owner.post(practice, json={"answer": "BFS"}).json()["correct"]
    retry = owner.post(path + "/study", json={"topic": "BFS"}).json()["practice"]
    assert retry["question"] != result["practice"]["question"]
    assert owner.post(path + "/practice/" + retry["id"], json={"answer": "bfs"}).json()[
        "correct"
    ]
    assert owner.get(path + "/evidence").json() == [
        {
            "topic": "bfs",
            "attempted": 2,
            "correct": 1,
            "first_correct": False,
            "latest_correct": True,
            "reminder": result["theory"][0],
        }
    ]
    for client in [other, owner]:
        cid = client.post(base + "/conversations", json={"title": "Exam"}).json()["id"]
        reply = client.post(
            base + "/chat",
            json={
                "conversation_id": cid,
                "personal_subject_id": sid,
                "question": "BFS",
            },
        )
        assert reply.status_code == (200 if client is owner else 404)
        if client is owner:
            assert "BFS uses a queue" in reply.text
            assert "pyq.pdf" in reply.text
            cleanup = base + "/conversations/private-source-replies"
            assert other.delete(cleanup).status_code == 204
            assert "BFS uses a queue" in owner.get(base + "/conversations/" + cid).text
            assert owner.delete(cleanup).status_code == 204
            history = owner.get(base + "/conversations/" + cid).text
            assert "Private PDF excerpts removed." in history
            assert "BFS uses a queue" not in history
    assert (
        owner.delete(
            base + "/documents/" + result["theory"][0]["document_id"]
        ).status_code
        == 204
    )
    assert owner.get(path + "/evidence").json()[0]["reminder"] is None
    assert owner.post(practice, json={"answer": "BFS"}).status_code == 404


def test_exam_subquestions_keep_their_own_text_and_marks() -> None:
    paper = (
        "Department of CSE\n"
        "Q. 1(a) Explain breadth-first search. (5 marks)\n"
        "       Include a worked example.\n"
        "    (b) Compare DFS with BFS. (8 marks)\n"
        "Q2. Choose a queue type.\n"
        "a) FIFO\nb) LIFO"
    )
    assert excerpts(paper, "pyq") == [
        "Q. 1(a) Explain breadth-first search. (5 marks) Include a worked example.",
        "(b) Compare DFS with BFS. (8 marks)",
        "Q2. Choose a queue type. a) FIFO b) LIFO",
    ]


def test_exam_labels_without_a_full_stop_and_cover_pages() -> None:
    assert excerpts(
        "Question 3 Explain the graph.\n4 (a) Define a tree.\n5b) Draw a queue.", "pyq"
    ) == [
        "Question 3 Explain the graph.",
        "4 (a) Define a tree.",
        "5b) Draw a queue.",
    ]
    assert (
        excerpts("2025 Engineering examination\n30 minutes\n(a) Attendance", "pyq")
        == []
    )


def test_pdf_line_wrap_after_number_does_not_make_a_phantom_question() -> None:
    assert excerpts("Q1\n(a) Draw a graph.\n(b) Trace BFS.", "pyq") == [
        "Q1 (a) Draw a graph.",
        "(b) Trace BFS.",
    ]
    assert excerpts("Q1\nChoose one option.\na) FIFO\nb) LIFO", "pyq") == [
        "Q1 Choose one option. a) FIFO b) LIFO",
    ]
