"""DenseNet121 inference for the trained 10-class tomato model."""

import json
import time
from pathlib import Path

import torch
from PIL import Image
from torchvision import models, transforms

WEIGHTS_DIR = Path(__file__).resolve().parent.parent / "weights"
MODEL_PATH = WEIGHTS_DIR / "best_densenet121.pth"
CLASS_NAMES_PATH = WEIGHTS_DIR / "densenet121_class_names.json"

with CLASS_NAMES_PATH.open("r", encoding="utf-8") as class_file:
    CLASS_NAMES = json.load(class_file)

if not isinstance(CLASS_NAMES, list) or len(CLASS_NAMES) != 10:
    raise ValueError("Expected exactly 10 ordered class names in densenet121_class_names.json")

# Rebuild the same DenseNet121 head used during training, then load its weights.
model = models.densenet121(weights=None)
model.classifier = torch.nn.Linear(model.classifier.in_features, len(CLASS_NAMES))
state_dict = torch.load(MODEL_PATH, map_location="cpu", weights_only=True)
model.load_state_dict(state_dict)
model.eval()

# Match validation/test preprocessing: direct resize, RGB, tensor, ImageNet normalization.
preprocess = transforms.Compose(
    [
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(
            mean=[0.485, 0.456, 0.406],
            std=[0.229, 0.224, 0.225],
        ),
    ]
)


def _display_name(class_name: str) -> str:
    plant, separator, disease = class_name.partition("_")
    if not separator:
        return class_name.replace("_", " ")
    words = disease.split("_")
    words = [
        word if any(character.isupper() for character in word[1:]) else word.lower()
        for word in words
    ]
    words[0] = words[0].capitalize()
    readable_disease = " ".join(words)
    return f"{plant} - {readable_disease}"


def predict_image(image: Image.Image) -> dict:
    """Run CPU inference and return the app's prediction fields."""
    started = time.perf_counter()
    input_tensor = preprocess(image).unsqueeze(0)

    with torch.no_grad():
        probabilities = torch.softmax(model(input_tensor), dim=1)[0]

    top_probabilities, top_indices = torch.topk(probabilities, k=3)
    best_index = int(top_indices[0])
    confidence = float(top_probabilities[0])
    top_k = [
        {
            "label": CLASS_NAMES[int(index)],
            "confidence": round(float(probability), 6),
        }
        for probability, index in zip(top_probabilities, top_indices)
    ]
    display_name = _display_name(CLASS_NAMES[best_index])

    return {
        "label": CLASS_NAMES[best_index],
        "display_name": display_name,
        "confidence": round(confidence, 6),
        "low_confidence": confidence < 0.70,
        "top_k": top_k,
        # Grad-CAM is not connected yet; the app handles a null heatmap.
        "heatmap": None,
        "explanation": "DenseNet121 prediction. Grad-CAM explanation is not connected yet.",
        "inference_ms": round((time.perf_counter() - started) * 1000, 2),
    }
