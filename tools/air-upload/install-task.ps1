# Crea o actualiza la tarea programada que sube la lista de AIR (ver README.md).
# Correr en PowerShell como administrador:
#   powershell -ExecutionPolicy Bypass -File C:\Proyectos\mgr-techno\tools\air-upload\install-task.ps1
#
# - Cada hora, todo el día.
# - Si la PC estaba apagada a la hora programada, corre apenas se prende (StartWhenAvailable).
# - Si una ejecución se cuelga, se corta a los 15 minutos: así no bloquea las siguientes
#   (con una instancia abierta, Windows rechaza las nuevas con 0x800710E0).
$ErrorActionPreference = "Stop"

$name = "MGR Techno - Lista AIR"
$runCmd = Join-Path $PSScriptRoot "run.cmd"

$action = New-ScheduledTaskAction -Execute $runCmd
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Hours 1)
$settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 15) `
    -MultipleInstances IgnoreNew

if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
    Set-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings | Out-Null
    Write-Host "Tarea actualizada: $name"
} else {
    Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings | Out-Null
    Write-Host "Tarea creada: $name"
}

$info = Get-ScheduledTaskInfo -TaskName $name
Write-Host "Próxima ejecución: $($info.NextRunTime)"
