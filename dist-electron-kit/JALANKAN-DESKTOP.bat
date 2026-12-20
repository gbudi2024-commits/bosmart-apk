@echo off
title Give Me Five Desktop Sekolah
cd /d "%~dp0"
if not exist node_modules (
  echo Menginstal komponen desktop pertama kali...
  call npm install
)
call npm start
