"""Simple FastAPI stub for the crop disease mobile app."""

from io import BytesIO

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD_BYTES = 10 * 1024 * 1024

app = FastAPI(title="Crop Disease Detection API")

# Open CORS is convenient for local demos. Restrict this before production use.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    """Let the phone check that the server is reachable."""
    return {"status": "ok"}


@app.post("/predict")
async def predict(file: UploadFile) -> dict:
    """Validate and normalize an uploaded image, then return a stub result."""
    contents = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds 10 MB limit")

    try:
        with Image.open(BytesIO(contents)) as source:
            source.load()  # Force decoding now so corrupt/truncated images fail here.
            image = ImageOps.exif_transpose(source).convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(status_code=400, detail="Not a valid image") from None

    # The normalized image is ready for the real preprocessing pipeline later.
    _ = image

    # REPLACE WITH REAL MODEL + GRAD-CAM LATER
    return {
        "label": "Tomato___Late_blight",
        "display_name": "Tomato - Late blight",
        "confidence": 0.93,
        "low_confidence": False,
        "top_k": [
            {"label": "Tomato___Late_blight", "confidence": 0.93},
            {"label": "Tomato___Early_blight", "confidence": 0.04},
            {"label": "Tomato___healthy", "confidence": 0.02},
        ],
        "heatmap": None,
        "explanation": "Stub response. Real model not connected yet.",
        "inference_ms": 0,
    }
