@echo off
title AURA ML Enterprise Business Guider
cd /d "%~dp0"
echo ========================================================
echo   AURA ML ENTERPRISE — AI BUSINESS ARCHITECT & GUIDER
echo ========================================================
echo.
echo Launching development server on http://localhost:5173 ...
echo.
call npm run dev -- --open
pause
