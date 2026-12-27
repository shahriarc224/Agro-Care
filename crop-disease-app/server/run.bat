@echo off
cd /d "%~dp0"
if not exist ".venv-win\Scripts\python.exe" (
  echo Create .venv-win first. See README.md.
  exit /b 1
)
".venv-win\Scripts\python.exe" -c "import socket; s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); s.connect(('8.8.8.8',80)); ip=s.getsockname()[0]; print('Phone URL: http://'+ip+':8000'); s.close()"
".venv-win\Scripts\python.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8000
