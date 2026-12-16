@echo off
rem 霧峰農工模擬器 — start the local server and open the game
cd /d "%~dp0"
start "" http://127.0.0.1:8080/
where python >nul 2>nul && (python serve.py 8080) || ("%USERPROFILE%\miniconda3\envs\forge3d\python.exe" serve.py 8080)
