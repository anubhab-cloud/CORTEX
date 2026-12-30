from app.ai.course_answer import comparison, direct_answer, select_evidence
from app.ai.retrieval import Source


def passage(topic: str, kind: str, body: str) -> Source:
    return Source(
        id=f"{topic}:{kind}",
        resource_id=None,
        course_id="c",
        subject_id="s",
        topic_id=topic,
        title=topic,
        version=1,
        section=kind,
        excerpt=f"Course / Module / {topic} • {kind}\n{body}",
    )


def test_direct_answer_preserves_rank_and_multiline_approved_content() -> None:
    example = passage("DFS", "Example", "Follow A.\nBacktrack to B.")
    term = passage("DFS", "Terminology", "Stack")
    recall = passage("DFS", "Stack · recall card", "Draw the path.")
    others = [
        passage("UCS", "Definition", "Other topic"),
        passage("DFS", "Subject", ""),
    ]
    hits = [example, *others, term, recall]
    assert select_evidence(hits, ["DFS"]) == [example, term, recall]
    assert direct_answer(example) == "DFS · Example\nFollow A.\nBacktrack to B."
    assert direct_answer(term) == "DFS · Key term\nStack"
    assert direct_answer(recall) == "DFS · Recall prompt\nDraw the path."
    assert select_evidence([], []) == []


def test_comparison_uses_requested_sections_without_fabricating_missing_topics() -> (
    None
):
    a = passage("BFS", "Example", "Visit the current level.")
    b = passage("DFS", "Example", "Follow a branch.\nBacktrack.")
    unknown = passage("Other", "Example", "Unrelated")
    selected = select_evidence(
        [a, unknown, b, passage("DFS", "Definition", "Secondary")],
        ["DFS", "BFS", "UCS"],
    )
    assert selected == [b, a]
    assert comparison(selected).rows == [
        ("DFS · Example", "Follow a branch.\nBacktrack."),
        ("BFS · Example", "Visit the current level."),
    ]
    assert select_evidence([unknown], ["DFS", "BFS"]) == []
