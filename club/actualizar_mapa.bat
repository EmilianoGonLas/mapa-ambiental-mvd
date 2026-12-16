@echo off
REM Respaldo para la PC del club: actualiza los datos y los sube a GitHub.
REM Programarlo con el Programador de tareas de Windows (ver README).
REM Requisitos: R con los paquetes sf y jsonlite, Git, y este repositorio clonado.

cd /d "%~dp0.."
git pull --quiet
"C:\Program Files\R\R-4.4.2\bin\Rscript.exe" R\actualizar.R >> club\registro.log 2>&1
git add docs\data
git diff --cached --quiet && goto fin
git commit -m "Datos actualizados (PC del club)"
git push
:fin
