"""Synthetic, end-to-end last-night revision acceptance on the live API boundary."""

from fastapi.testclient import TestClient
from test_chat import students as students  # noqa: PLC0414


def test_night_exam_upload_rank_and_answer(
    students: tuple[TestClient, TestClient],
) -> None:
    owner, other = students
    api = "/api/v1"
    root = api + "/cram/subjects"
    sid = owner.post(
        root,
        json={
            "title": "AI night revision",
            "syllabus": "Breadth-first search (BFS)\nDepth-first search (DFS)\nLogic",
        },
    ).json()["id"]
    endpoint = root + "/" + sid

    def attach(name: str, body: str, kind: str, year: int | None = None) -> str:
        uploaded = owner.post(
            api + "/documents/text", json={"name": name, "text": body}
        )
        assert uploaded.status_code == 201, uploaded.text
        identifier: str = uploaded.json()["id"]
        assert (
            owner.post(
                endpoint + "/sources",
                json={"document_id": identifier, "kind": kind, "paper_year": year},
            ).status_code
            == 204
        )
        return identifier

    notes = attach(
        "Reviewed lecture notebook",
        "Breadth-first search (BFS) explores a graph level by level. BFS uses a FIFO queue and marks nodes visited when enqueued. Starting at A with neighbours B and C, BFS visits A then B then C. DFS instead explores one branch deeply using a stack.",
        "theory",
    )
    attach(
        "2023 engineering paper",
        "1. Explain breadth-first search (BFS). (10 marks)\n2. Define a stack. (2 marks)",
        "pyq",
        2023,
    )
    attach(
        "2024 engineering paper",
        "1. Explain breadth-first search (BFS). (10 marks)\n2. Describe propositional logic. (5 marks)",
        "pyq",
        2024,
    )
    faculty = attach(
        "Faculty important questions",
        "1. Explain breadth-first search (BFS).\n2. Compare DFS and BFS.",
        "theory",
    )
    payload = {
        "minutes": 120,
        "faculty_questions": "Explain breadth-first search (BFS).",
        "faculty_document_ids": [faculty],
    }
    response = owner.post(endpoint + "/priorities", json=payload)
    assert response.status_code == 200, response.text
    plan = response.json()
    assert plan["paper_count"] == 2
    assert 0 < sum(item["minutes"] for item in plan["items"]) <= 120
    candidates = [
        item
        for item in plan["items"]
        if "breadth-first search" in item["question"].lower()
        or "bfs" in item["question"].lower()
    ]
    assert candidates
    top = max(candidates, key=lambda item: item["paper_count"])
    assert top["faculty"] is True and top["paper_count"] == 2
    assert set(top["years"]) == {2023, 2024}
    assert top["reason"] and top["sources"]
    assert other.post(endpoint + "/priorities", json=payload).status_code == 404

    answer = owner.post(
        endpoint + "/answer", json={"question": top["question"], "mode": "10-mark"}
    )
    assert answer.status_code == 200, answer.text
    solved = answer.json()
    assert solved["status"] == "grounded"
    assert notes in {source["document_id"] for source in solved["sources"]}
    assert (
        "queue" in " ".join(section["text"] for section in solved["sections"]).lower()
    )
    assert (
        other.post(
            endpoint + "/answer", json={"question": "BFS", "mode": "quick"}
        ).status_code
        == 404
    )
    insufficient = owner.post(
        endpoint + "/answer", json={"question": "Quantum entanglement", "mode": "quick"}
    )
    assert insufficient.status_code == 200
    assert insufficient.json()["status"] == "insufficient"
