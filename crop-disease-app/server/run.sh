#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
source .venv/bin/activate
python -c 'import socket; s=socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(("8.8.8.8", 80)); print(f"Laptop LAN IP: {s.getsockname()[0]}\nPhone URL: http://{s.getsockname()[0]}:8000"); s.close()'
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
