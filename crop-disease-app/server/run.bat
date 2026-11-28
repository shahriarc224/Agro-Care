@echo off
cd /d "%~dp0"
call .venv\Scripts\activate.bat
python -c "import socket; s=socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(('8.8.8.8', 80)); ip=s.getsockname()[0]; print('Laptop LAN IP: '+ip+'\nPhone URL: http://'+ip+':8000'); s.close()"
uvicorn app.main:app --host 0.0.0.0 --port 8000
