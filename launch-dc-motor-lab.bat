@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Starting 3D DC Motor Physics Lab at http://127.0.0.1:8795/interactive.html ...
start "" "http://127.0.0.1:8795/interactive.html"
python -m http.server 8795 --bind 127.0.0.1
