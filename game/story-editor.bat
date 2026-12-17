@echo off
rem Story editor: starts the local server and opens the page where the lines of the story can be rewritten
cd /d "%~dp0"
start "" http://127.0.0.1:8080/tools/story-editor.html
where python >nul 2>nul && (python serve.py 8080) || ("%USERPROFILE%\miniconda3\envs\forge3d\python.exe" serve.py 8080)
