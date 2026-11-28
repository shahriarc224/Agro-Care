"""API tests using FastAPI's in-process test client."""

from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image

from app.main import app

client = TestClient(app)


def test_health_returns_ok() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_predict_rejects_invalid_image_bytes() -> None:
    response = client.post(
        "/predict", files={"file": ("leaf.jpg", b"not an image", "image/jpeg")}
    )
    assert response.status_code == 400
    assert response.json() == {"detail": "Not a valid image"}


def test_predict_returns_stub_for_valid_image() -> None:
    image_bytes = BytesIO()
    Image.new("RGB", (8, 8), color="green").save(image_bytes, format="PNG")
    response = client.post(
        "/predict",
        files={"file": ("leaf.png", image_bytes.getvalue(), "image/png")},
    )
    assert response.status_code == 200
    result = response.json()
    assert {"label", "confidence", "top_k", "explanation"} <= result.keys()
