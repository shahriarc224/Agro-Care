"""EfficientNet-B4 inference using the checkpoint and transforms from the notebook."""

from functools import lru_cache
from pathlib import Path
from time import perf_counter

import torch
from PIL import Image
from torch import nn
from torchvision import transforms
from torchvision.models import efficientnet_b4

CHECKPOINT = Path(__file__).resolve().parent.parent / "models" / "efficientnet_b4_k6_fold3_best.pth"

# The notebook builds class_to_idx from sorted class directory names.
CLASS_NAMES = [
    "Tomato_Bacterial_spot",
    "Tomato_Early_blight",
    "Tomato_Late_blight",
    "Tomato_Leaf_Mold",
    "Tomato_Septoria_leaf_spot",
    "Tomato_Spider_mites_Two_spotted_spider_mite",
    "Tomato_Target_Spot",
    "Tomato_Tomato_YellowLeaf_Curl_Virus",
    "Tomato_Tomato_mosaic_virus",
    "Tomato_healthy",
]
DISPLAY_NAMES = [
    "Bacterial spot", "Early blight", "Late blight", "Leaf mold",
    "Septoria leaf spot", "Two-spotted spider mite damage", "Target spot",
    "Tomato yellow leaf curl virus", "Tomato mosaic virus", "Healthy leaf",
]
TRANSFORM = transforms.Compose([
    transforms.Resize((380, 380)),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
])


class LeafClassifier:
    def __init__(self, checkpoint: Path = CHECKPOINT):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        model = efficientnet_b4(weights=None)
        model.classifier[1] = nn.Linear(model.classifier[1].in_features, len(CLASS_NAMES))
        state = torch.load(checkpoint, map_location="cpu", weights_only=True)
        model.load_state_dict(state, strict=True)
        self.model = model.to(self.device).eval()

    @torch.inference_mode()
    def predict(self, image: Image.Image) -> dict:
        start = perf_counter()
        tensor = TRANSFORM(image.convert("RGB")).unsqueeze(0).to(self.device)
        probabilities = self.model(tensor).softmax(dim=1)[0].cpu()
        values, indices = probabilities.topk(3)
        index = int(indices[0])
        confidence = float(values[0])
        low_confidence = confidence < 0.70
        return {
            "label": CLASS_NAMES[index],
            "display_name": DISPLAY_NAMES[index],
            "confidence": confidence,
            "low_confidence": low_confidence,
            "top_k": [
                {"label": CLASS_NAMES[int(i)], "confidence": float(v)}
                for v, i in zip(values, indices)
            ],
            "heatmap": None,
            "explanation": (
                "The model is uncertain. Try a clearer photo of one tomato leaf."
                if low_confidence else
                "This is the model's most likely class. Confirm symptoms before treatment."
            ),
            "inference_ms": round((perf_counter() - start) * 1000),
        }


@lru_cache(maxsize=1)
def get_classifier() -> LeafClassifier:
    return LeafClassifier()
