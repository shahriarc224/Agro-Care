"""FastAPI backend for tomato leaf classification."""

from contextlib import asynccontextmanager
from io import BytesIO

from fastapi import Depends, FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps, UnidentifiedImageError

from .image_blur import is_blurry
from .model import LeafClassifier, get_classifier

MAX_UPLOAD_BYTES = 10 * 1024 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Fail at startup if the checkpoint cannot be loaded.
    get_classifier()
    yield


app = FastAPI(title="Tomato Leaf Disease Detection API", lifespan=lifespan)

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


def read_image(file: UploadFile) -> Image.Image:
    """Decode an upload and reject blurry photos."""
    file.file.seek(0)
    contents = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds 10 MB limit")

    try:
        with Image.open(BytesIO(contents)) as source:
            source.load()  # Force decoding now so corrupt/truncated images fail here.
            image = ImageOps.exif_transpose(source).convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(status_code=400, detail="Not a valid image") from None

    if is_blurry(image):
        raise HTTPException(status_code=400, detail="Blurry image, click again")
    return image


@app.post("/validate-image")
def validate_image(file: UploadFile) -> dict[str, bool]:
    read_image(file)
    return {"valid": True}


@app.post("/predict")
def predict(file: UploadFile, classifier: LeafClassifier = Depends(get_classifier)) -> dict:
    image = read_image(file)
    return classifier.predict(image)
