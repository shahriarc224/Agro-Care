# Crop disease detection server

This server runs the trained 10-class DenseNet121 model on the CPU. The setup below matches the development machine: Linux, Python 3.12.3. On another computer, use its matching venv activation command.

The model loader expects `weights/best_densenet121.pth` and `weights/densenet121_class_names.json`. It loads the checkpoint once when the server starts. Grad-CAM is not connected yet, so `heatmap` is `null`.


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


## Processed photo uploads

The app removes edge-connected background pixels on the phone and asks for
confirmation before uploading a transparent PNG to /predict. The server
composites transparent pixels onto white before RGB inference. This changes
the model's input distribution, so compare predictions against real photos
before relying on them. Flood fill works best with a uniform background.

The alternative EfficientNet implementation is preserved in
app/efficientnet_model.py. The active server uses DenseNet121 in app/model.py.
