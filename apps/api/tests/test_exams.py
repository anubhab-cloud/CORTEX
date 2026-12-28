from datetime import date, timedelta
from uuid import uuid4

from fastapi.testclient import TestClient
from test_chat import students as students  # noqa: PLC0414 - pytest fixture export


def test_private_plans_and_grades(students: tuple[TestClient, TestClient]) -> None:
    a, b = students
    deadline = (date.today() + timedelta(days=7)).isoformat()
    payload = {
        "deadline": deadline,
        "topics": ["0201"],
        "weekday_minutes": 50,
        "weekend_minutes": 50,
    }
    url = "/api/v1"
    preview = a.post(url + "/plans/preview", json=payload)
    assert preview.status_code == 200, preview.text
    p = preview.json()
    assert p["schedule"]["status"] == "feasible" and p["id"]
    assert a.get(url + "/plans").json() == []
    confirmation = url + "/plans/" + p["id"] + "/confirm"
    key = {"key": str(uuid4())}
    assert b.post(confirmation, json=key).status_code == 404
    assert a.post(confirmation, json=key).json() == p
    assert a.post(confirmation, json=key).json() == p
    assert a.post(confirmation, json={"key": str(uuid4())}).status_code == 409
    assert a.get(url + "/plans").json() == [p]
    assert b.get(url + "/plans").json() == []
    recalculate = url + "/plans/" + p["id"] + "/recalculate"
    assert b.post(recalculate, json=payload).status_code == 404
    revised = a.post(recalculate, json=payload).json()
    sibling = a.post(recalculate, json=payload).json()
    assert (
        a.post(url + "/plans/" + revised["id"] + "/confirm", json=key).status_code
        == 200
    )
    assert (
        a.post(url + "/plans/" + sibling["id"] + "/confirm", json=key).status_code
        == 409
    )
    latest = a.post(url + "/plans/preview", json=payload).json()
    assert a.put(url + "/progress/0201", json={"completed": True}).status_code == 204
    assert (
        a.post(url + "/plans/" + latest["id"] + "/confirm", json=key).status_code == 409
    )
    quiz = a.post(url + "/quizzes", json={"topics": ["0201"]})
    assert quiz.status_code == 201, quiz.text
    q = quiz.json()
    assert "answer" not in q["questions"][0]
    attempt = url + "/quizzes/" + q["id"] + "/attempts"
    assert b.post(attempt, json={"choices": [0]}).status_code == 404
    assert a.post(attempt, json={"choices": [99]}).status_code == 422
    grade = a.post(attempt, json={"choices": [0]}).json()
    assert grade["total"] == 1
    assert a.post(attempt, json={"choices": [0]}).json() == grade
    assert a.post(attempt, json={"choices": [1]}).status_code == 409
    assert a.get(url + "/quizzes/attempts").json() == [grade]
    assert b.get(url + "/quizzes/attempts").json() == []
    evidence = a.get(url + "/analytics/learning").json()
    assert evidence[0]["topic"] == "0201" and evidence[0]["attempts"] == 1
    assert evidence[0]["correct"] == grade["score"]
    assert b.get(url + "/analytics/learning").json() == []
    blocked = a.post(
        url + "/plans/preview",
        json={**payload, "reserved_minutes": 45, "durations": {"0201": 60}},
    ).json()
    assert blocked["schedule"]["status"] == "infeasible"


def test_timed_quiz_saves_answers_and_enforces_deadline(
    students: tuple[TestClient, TestClient],
) -> None:
    from sqlalchemy import text

    from app.main import app

    a, b = students
    url = "/api/v1/quizzes"
    assert a.get(url + "/active").json() is None
    assert (
        a.post(url, json={"topics": ["0201"], "duration_minutes": 0}).status_code == 422
    )
    q = a.post(url, json={"topics": ["0201", "0202"], "duration_minutes": 5})
    assert q.status_code == 201, q.text
    quiz = q.json()
    assert quiz["remaining_seconds"] == 300
    assert quiz["draft_choices"] == [None, None]
    assert all("answer" not in question for question in quiz["questions"])
    path = url + "/" + quiz["id"]
    assert (
        a.post(url, json={"topics": ["0201"], "duration_minutes": 5}).status_code == 409
    )
    assert b.get(url + "/active").json() is None
    assert (
        b.put(path + "/answers", json={"question": 0, "choice": 0}).status_code == 404
    )
    assert b.post(path + "/finish").status_code == 404
    assert (
        a.put(path + "/answers", json={"question": 99, "choice": 0}).status_code == 422
    )
    assert (
        a.put(path + "/answers", json={"question": 0, "choice": 99}).status_code == 422
    )
    response = a.put(path + "/answers", json={"question": 0, "choice": 0})
    assert response.status_code == 200, response.text
    assert response.json()["draft_choices"] == [0, None]
    saved = a.get(url + "/active").json()
    assert saved["id"] == quiz["id"] and saved["draft_choices"] == [0, None]
    # Advance the server deadline, independent of any client timer or request payload.
    with app.state.db.begin() as db:
        db.execute(
            text(
                "UPDATE exam_quizzes SET expires_at=now()-interval '1 second' WHERE id=:id"
            ),
            {"id": quiz["id"]},
        )
    assert a.get(url + "/active").json()["remaining_seconds"] == 0
    assert (
        a.put(path + "/answers", json={"question": 1, "choice": 0}).status_code == 409
    )
    assert a.post(path + "/attempts", json={"choices": [0, 0]}).status_code == 409
    grade = a.post(path + "/finish")
    assert grade.status_code == 200, grade.text
    assert grade.json()["total"] == 2
    assert grade.json()["feedback"][1]["correct"] is False
    assert a.post(path + "/finish").json() == grade.json()
    assert a.get(url + "/active").json() is None
    assert a.get(url + "/attempts").json() == [grade.json()]
    assert len(a.get("/api/v1/analytics/learning").json()) == 2
    assert b.get(url + "/attempts").json() == []
    assert (
        a.post(url, json={"topics": ["0201"], "duration_minutes": 5}).status_code == 201
    )


def test_unenrollment_blocks_timed_content_but_allows_discard(
    students: tuple[TestClient, TestClient],
) -> None:
    a, b = students
    url = "/api/v1/quizzes"
    q = a.post(url, json={"topics": ["0201"], "duration_minutes": 5}).json()
    path = url + "/" + q["id"]
    assert (
        a.put(path + "/answers", json={"question": 0, "choice": 0}).status_code == 200
    )
    assert a.put("/api/v1/enrollments", json={"subjects": ["DM101"]}).status_code == 200
    active = a.get(url + "/active").json()
    assert active["can_resume"] is False
    assert active["questions"] == [] and active["draft_choices"] is None
    assert (
        a.put(path + "/answers", json={"question": 0, "choice": 1}).status_code == 404
    )
    assert a.post(path + "/finish").status_code == 404
    assert b.delete(path).status_code == 404
    assert a.delete(path).status_code == 204
    assert a.get(url + "/active").json() is None
    assert a.get(url + "/attempts").json() == []
    assert (
        a.post(url, json={"topics": ["0601"], "duration_minutes": 5}).status_code == 201
    )
