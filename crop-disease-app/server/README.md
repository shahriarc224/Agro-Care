# Crop disease detection stub server

This is a local networking stub for the mobile app. It validates uploaded images and returns a fixed prediction; no trained model or Grad-CAM is connected yet. The setup below matches the development machine: Linux, Python 3.12.3. On another computer, use its matching venv activation command.

## Set up

From this `server` directory:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

`requirements.txt` is the `pip freeze` snapshot for the working environment. To refresh it after changing packages, use `python -m pip freeze > requirements.txt`.

Windows PowerShell activation is `.venv\Scripts\Activate.ps1`; Command Prompt activation is `.venv\Scripts\activate.bat`.

## Run

On macOS/Linux, run `./run.sh`. On Windows, double-click `run.bat` or run it from Command Prompt. Each script activates the virtual environment, prints the laptop's LAN IP and phone URL, then starts Uvicorn on `0.0.0.0:8000`.

To find the IP manually, use the `Laptop LAN IP` printed by the script. It is detected with a UDP socket and can change when you join a different Wi-Fi network. Use `http://<ip>:8000/health` on the phone.

## Firewall

- **Windows:** When Windows Defender Firewall prompts for Python, allow access on **Private networks**. Otherwise, create an inbound TCP rule for port `8000` on the Private profile.
- **macOS:** In **System Settings → Network → Firewall → Options**, allow incoming connections for Python (or the terminal app running it).
- **Linux with UFW:** run `sudo ufw allow 8000/tcp`; remove it later with `sudo ufw delete allow 8000/tcp`.

Keep the phone and laptop on the same Wi-Fi. Some guest networks enable client isolation, which prevents devices from reaching one another.

## API

- `GET /health` returns `{"status":"ok"}`.
- `POST /predict` accepts a multipart field named `file`, limited to 10 MB, verifies and normalizes the image, and returns the stub prediction.

Test from the laptop with a sample image in this directory:

```bash
curl -F "file=@sample.jpg" http://localhost:8000/predict
```

Run the API tests from this directory with `pytest`.
