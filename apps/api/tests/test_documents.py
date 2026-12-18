from io import BytesIO

from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject
from test_chat import students as students  # noqa: PLC0414 - pytest fixture export


def test_private_document(students: tuple[TestClient, TestClient]) -> None:
    a, b = students
    root = "/api/v1/documents"
    pdf = PdfWriter()
    for sentence in [
        "Breadth-first search uses a queue.",
        "Heuristics guide informed search.",
    ]:
        page = pdf.add_blank_page(300, 300)
        page[NameObject("/Resources")] = DictionaryObject(
            {
                NameObject("/Font"): DictionaryObject(
                    {
                        NameObject("/F1"): DictionaryObject(
                            {
                                NameObject("/Type"): NameObject("/Font"),
                                NameObject("/Subtype"): NameObject("/Type1"),
                                NameObject("/BaseFont"): NameObject("/Helvetica"),
                            }
                        )
                    }
                )
            }
        )
        stream = DecodedStreamObject()
        stream.set_data(f"BT /F1 12 Tf 20 250 Td ({sentence}) Tj ET".encode())
        page[NameObject("/Contents")] = stream
    buf = BytesIO()
    pdf.write(buf)
    header = {"Content-Type": "application/pdf"}
    assert (
        a.post(root + "?name=bad", content=b"not pdf", headers=header).status_code
        == 422
    )
    assert (
        a.post(
            root + "?name=large", content=b"x" * 2_000_001, headers=header
        ).status_code
        == 413
    )
    res = a.post(root + "?name=Synthetic", content=buf.getvalue(), headers=header)
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["pages"] == 2
    path = root + "/" + data["id"]
    hit = a.get(path + "/search?q=heuristics").json()[0]
    assert hit["page"] == 2 and "Heuristics" in hit["excerpt"]
    assert a.get(path + "/search?q=qwerty").json() == []
    assert b.get(root).json() == []
    assert b.get(path + "/pages/2").status_code == 404
    assert b.get(path + "/search?q=heuristics").status_code == 404
    assert b.delete(path).status_code == 404
    assert a.delete(path).status_code == 204
    assert a.get(path + "/pages/2").status_code == 404
