"""API tests with a fake classifier so no model inference is needed."""
from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

import app.main as main

client = TestClient(main.app)


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


def test_invalid_image():
    response = client.post("/predict", files={"file": ("leaf.png", b"invalid", "image/png")})
    assert response.status_code == 400
    assert response.json()["detail"] == "Not a valid image"


def test_transparent_png_reaches_model_as_rgb(monkeypatch):
    image = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    ImageDraw.Draw(image).rectangle((8, 8, 24, 24), fill=(10, 130, 20, 255))
    data = BytesIO()
    image.save(data, format="PNG")
    received = []

    def predict(rgb):
        received.append(rgb)
        return {"label": "test", "confidence": 0.9, "top_k": [], "explanation": "test"}

    monkeypatch.setattr(main, "predict_image", predict)
    monkeypatch.setattr(main, "is_blurry", lambda _: False)
    response = client.post("/predict", files={"file": ("leaf.png", data.getvalue(), "image/png")})
    assert response.status_code == 200
    assert received[0].mode == "RGB"
    assert received[0].getpixel((0, 0)) == (255, 255, 255)
    assert received[0].getpixel((12, 12)) == (10, 130, 20)


def test_blurry_image_is_rejected():
    data = BytesIO()
    Image.new("RGB", (512, 512), "green").save(data, format="PNG")
    for endpoint in ("/validate-image", "/predict"):
        response = client.post(endpoint, files={"file": ("leaf.png", data.getvalue(), "image/png")})
        assert response.status_code == 400
        assert response.json()["detail"] == "Blurry image, click again"
