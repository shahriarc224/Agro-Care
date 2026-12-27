# Tomato leaf classification server

The FastAPI server loads models/efficientnet_b4_k6_fold3_best.pth on startup.
It uses the ten class names and 380 x 380 ImageNet-normalized evaluation
transform from notebooks/08-kfold-efficientnetb4-k6.ipynb. CUDA is used if
available; otherwise inference runs on CPU. The model is a single fold
checkpoint, not an ensemble.

## Windows setup

From this server directory, create a fresh Windows environment. The existing
.venv was created on Linux and cannot be used on Windows.

    py -3.13 -m venv .venv-win
    .\.venv-win\Scripts\python.exe -m pip install --upgrade pip
    .\.venv-win\Scripts\python.exe -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
    .\.venv-win\Scripts\python.exe -m pip install -r requirements.txt
    .\.venv-win\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000

If Python 3.13 is unavailable, use a supported installed Python version and
substitute its launcher version. The CPU wheel command is for CPU inference.
You can also run run.bat after setup.

## Test

    .\.venv-win\Scripts\python.exe -m pytest

API unit tests use a fake classifier. To verify the real checkpoint, start the
server and send a leaf photo to POST /predict. GET /health confirms connectivity.
Use a multipart field named file. The response includes the class, confidence,
top three classes and inference time.

On the phone, enter the laptop LAN URL printed by run.bat in AgroCare settings.
Both devices must be on the same Wi-Fi for this URL. Allow Python on Windows
Private networks if prompted. Remote access needs a separately secured HTTPS
endpoint. The current backend is intended for local testing.

The 0.70 low-confidence threshold is a provisional UI warning. Softmax scores
are not calibrated probabilities of disease. Field validation is still needed.
Grad-CAM is not implemented.

