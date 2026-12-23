@echo off
setlocal
where gh.exe >nul 2>nul || (echo Potreban je GitHub CLI. & exit /b 1)
call :findjava
if defined JDK goto run
echo Potreban je JDK 21. Pokrecem WinGet instalaciju Temurin JDK 21.
winget install --exact --id EclipseAdoptium.Temurin.21.JDK --source winget
call :findjava
if not defined JDK (echo Instaliraj JDK 21 i ponovo pokreni setup-lite.cmd. & exit /b 1)
:run
"%JDK%\bin\java.exe" "%~dp0tools\SetupLite.java"
exit /b %errorlevel%

:findjava
set "JDK="
if defined JAVA_HOME call :check "%JAVA_HOME%"
for /d %%D in ("%ProgramFiles%\Eclipse Adoptium\jdk-*" "%ProgramFiles%\Java\jdk-*" "%ProgramFiles%\Microsoft\jdk-*") do call :check "%%~D"
for %%D in (javac.exe) do if not "%%~$PATH:D"=="" call :check "%%~dp$PATH:D.."
exit /b

:check
if defined JDK exit /b
if not exist "%~1\bin\keytool.exe" exit /b
if not exist "%~1\bin\javac.exe" exit /b
"%~1\bin\java.exe" -version 2>&1 | findstr /r "version.*1[789]\. version.*[2-9][0-9]\." >nul && set "JDK=%~1"
exit /b
