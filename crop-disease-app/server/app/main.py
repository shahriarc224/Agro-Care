"""FastAPI backend for tomato leaf classification."""
from io import BytesIO

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps, UnidentifiedImageError

from .image_blur import is_blurry
from .model import predict_image

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
app = FastAPI(title="Tomato Leaf Disease Detection API")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


def read_image(file: UploadFile) -> Image.Image:
    """Decode PNG or JPEG, correct orientation and composite transparency for RGB models."""
    file.file.seek(0)
    contents = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds 10 MB limit")
    try:
        with Image.open(BytesIO(contents)) as source:
            source.load()
            oriented = ImageOps.exif_transpose(source)
            if "A" in oriented.getbands() or "transparency" in oriented.info:
                rgba = oriented.convert("RGBA")
                background = Image.new("RGBA", rgba.size, "white")
                image = Image.alpha_composite(background, rgba).convert("RGB")
            else:
                image = oriented.convert("RGB")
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
def predict(file: UploadFile) -> dict:
    return predict_image(read_image(file))
