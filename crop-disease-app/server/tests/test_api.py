"""API tests using FastAPI's in-process test client."""

from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.main import app
from app.model import get_classifier

client = TestClient(app)


class FakeClassifier:
    def predict(self, image: Image.Image) -> dict:
        return {
            "label": "Tomato_healthy",
            "confidence": 0.95,
            "top_k": [{"label": "Tomato_healthy", "confidence": 0.95}],
            "explanation": "Test prediction",
        }


@pytest.fixture(autouse=True)
def override_classifier():
    app.dependency_overrides[get_classifier] = lambda: FakeClassifier()
    yield
    app.dependency_overrides.pop(get_classifier, None)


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


def test_predict_returns_classifier_result_for_valid_image() -> None:
    image_bytes = BytesIO()
    image = Image.new("RGB", (512, 512), color="green")
    draw = ImageDraw.Draw(image)
    for x in range(0, 512, 16):
        draw.rectangle((x, 0, x + 7, 511), fill="white")
    image.save(image_bytes, format="PNG")
    response = client.post(
        "/predict",
        files={"file": ("leaf.png", image_bytes.getvalue(), "image/png")},
    )
    assert response.status_code == 200
    result = response.json()
    assert {"label", "confidence", "top_k", "explanation"} <= result.keys()
    assert result["label"] == "Tomato_healthy"


def test_blurry_image_is_rejected() -> None:
    data = BytesIO()
    Image.new("RGB", (512, 512), color="green").save(data, format="PNG")
    for endpoint in ("/validate-image", "/predict"):
        response = client.post(endpoint, files={"file": ("leaf.png", data.getvalue(), "image/png")})
        assert response.status_code == 400
        assert response.json()["detail"] == "Blurry image, click again"


