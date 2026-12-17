@echo off
rem Builds the Project Manager converter engine (no window) into ..\converter\
rem Run once; Project Manager finds it automatically. Needs Python 3.11+ (python.org).
cd /d "%~dp0"
if not exist .venv (
    python -m venv .venv || goto :err
    .venv\Scripts\python -m pip install --upgrade pip
    .venv\Scripts\python -m pip install -r requirements.txt || goto :err
)
rem --onedir: starts in about a second (a --onefile exe unpacks ~150 MB on every run)
.venv\Scripts\pyinstaller --noconfirm --clean --onedir --console --name pm-converter-engine ^
  --collect-data docx --collect-submodules winrt --collect-submodules pdf2docx ^
  --exclude-module tkinter --exclude-module customtkinter ^
  --exclude-module onnxruntime --exclude-module pymupdf4llm --exclude-module pymupdf_layout ^
  --exclude-module matplotlib --exclude-module scipy --exclude-module pandas ^
  --distpath "%~dp0..\converter-dist" --workpath build --specpath build pm_engine.py || goto :err
if exist "%~dp0..\converter" rmdir /s /q "%~dp0..\converter"
move "%~dp0..\converter-dist\pm-converter-engine" "%~dp0..\converter" >nul
rmdir /s /q "%~dp0..\converter-dist"
rmdir /s /q build
echo.
echo Hotovo: %~dp0..\converter\pm-converter-engine.exe
echo Project Manager ho najde automaticky (Converter -^> Skontrolovat znova).
pause
exit /b 0
:err
echo.
echo Build zlyhal. Skontroluj, ze mas nainstalovany Python 3.11+ (python.org) a internet pre pip.
pause
exit /b 1
