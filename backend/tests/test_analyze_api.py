import pytest
from fastapi.testclient import TestClient

from codeweft_core import Graph


def test_valid_code_returns_graph(client: TestClient) -> None:
    code = "def a():\n    b()\n\n\ndef b():\n    pass\n"

    response = client.post("/analyze", json={"code": code})

    assert response.status_code == 200
    body = response.json()
    assert len(body["nodes"]) == 3
    assert body["errors"] == []


def test_syntax_error_returns_200_with_errors(client: TestClient) -> None:
    code = "x = 1\n\ndef greet(name)\n    return name\n"

    response = client.post("/analyze", json={"code": code})

    assert response.status_code == 200
    body = response.json()
    assert body["nodes"] == []
    assert len(body["errors"]) == 1
    assert body["errors"][0]["line"] == 3


def test_empty_code_returns_only_module_node(client: TestClient) -> None:
    response = client.post("/analyze", json={"code": ""})

    assert response.status_code == 200
    assert [n["id"] for n in response.json()["nodes"]] == ["main"]


def test_code_over_limit_returns_413(client: TestClient) -> None:
    response = client.post("/analyze", json={"code": "#" * 101_000})

    assert response.status_code == 413


def test_missing_code_returns_422(client: TestClient) -> None:
    response = client.post("/analyze", json={"filename": "main.py"})

    assert response.status_code == 422


def test_unexpected_error_returns_500(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    def boom(code: str, filename: str = "main.py") -> Graph:
        raise RuntimeError("boom")

    monkeypatch.setattr("app.api.analyze.parse", boom)

    response = client.post("/analyze", json={"code": "x = 1"})

    assert response.status_code == 500
    assert response.json() == {"detail": "internal error analysing code"}


def test_endpoint_is_documented(client: TestClient) -> None:
    spec = client.get("/openapi.json").json()

    assert spec["paths"]["/analyze"]["post"]["summary"] == "Turn Python code into a graph"
