@echo off
title Build Installer EXE - Give Me Five Sekolah
cd /d "%~dp0"
echo Memasang dependensi Electron...
call npm install
echo Membangun file .EXE Windows (Installer & Portable)...
call npm run dist:win
echo Selesai! Cek folder "dist" di dalam direktori ini.
pause
