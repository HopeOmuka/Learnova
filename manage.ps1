<#
.SYNOPSIS
    Manage the Learnova application from one place.

.DESCRIPTION
    Starts and stops the local server, opens the app, shows its status, runs
    the tests and the build, seeds or resets the demo database, backs up the
    database, and opens the project folders.

    By default it shows a console menu. With -Gui it opens a small Windows
    Forms window instead. Everything runs on this computer; no internet is
    needed.

.EXAMPLE
    .\manage.ps1

.EXAMPLE
    .\manage.ps1 -Gui

.NOTES
    If Windows blocks the script, run it through manage.cmd, or:
    powershell -ExecutionPolicy Bypass -File .\manage.ps1
#>
param(
    [switch]$Gui,
    [switch]$NoMenu
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = $PSScriptRoot
$RunDir = Join-Path $ProjectRoot '.run'
$LogDir = Join-Path $ProjectRoot 'logs'
$PidFile = Join-Path $RunDir 'server.pid'

New-Item -ItemType Directory -Force -Path $RunDir, $LogDir | Out-Null

$script:GuiOutput = $null
$script:GuiJob = $null
$script:GuiTimer = $null
$script:GuiStatusServer = $null
$script:GuiStatusPort = $null
$script:GuiStatusHealth = $null
$script:GuiStatusDb = $null

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

function Get-ServerPort {
    $envFile = Join-Path $ProjectRoot '.env'
    if (Test-Path $envFile) {
        $line = Get-Content $envFile | Where-Object { $_ -match '^\s*PORT\s*=\s*(\d+)' } | Select-Object -First 1
        if ($line -and $line -match '^\s*PORT\s*=\s*(\d+)') { return [int]$Matches[1] }
    }
    return 4000
}

function Get-NodePath {
    $candidates = @(
        'C:\Program Files\nodejs\node.exe',
        (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe')
    )
    foreach ($candidate in $candidates) {
        if (Test-Path $candidate) { return $candidate }
    }
    $command = Get-Command node -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    throw 'Node.js was not found. Install it with: winget install OpenJS.NodeJS.LTS'
}

function Get-NpmPath {
    $node = Get-NodePath
    $npm = Join-Path (Split-Path $node) 'npm.cmd'
    if (Test-Path $npm) { return $npm }
    return 'npm.cmd'
}

function Write-Ui {
    param([string]$Text = '', [string]$Color = '')
    if ($script:GuiOutput) {
        $script:GuiOutput.SelectionStart = $script:GuiOutput.TextLength
        if ($Color) {
            $script:GuiOutput.SelectionColor = [System.Drawing.Color]::FromName($Color)
        } else {
            $script:GuiOutput.SelectionColor = $script:GuiOutput.ForeColor
        }
        $script:GuiOutput.AppendText($Text + [Environment]::NewLine)
        $script:GuiOutput.SelectionStart = $script:GuiOutput.TextLength
        $script:GuiOutput.ScrollToCaret()
    } elseif ($Color) {
        Write-Host $Text -ForegroundColor $Color
    } else {
        Write-Host $Text
    }
}

function Get-PortOwner {
    try {
        $connection = Get-NetTCPConnection -LocalPort (Get-ServerPort) -State Listen -ErrorAction SilentlyContinue |
            Select-Object -First 1
        if ($connection) { return [int]$connection.OwningProcess }
    } catch { }
    return $null
}

function Get-ServerProcess {
    if (-not (Test-Path $PidFile)) { return $null }
    $serverPid = 0
    $stored = Get-Content $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1
    [void][int]::TryParse($stored, [ref]$serverPid)
    if ($serverPid -gt 0) {
        $process = Get-Process -Id $serverPid -ErrorAction SilentlyContinue
        if ($process -and $process.ProcessName -eq 'node') { return $process }
    }
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
    return $null
}

function Test-ServerHealth {
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:$(Get-ServerPort)/api/health" -UseBasicParsing -TimeoutSec 2
        return $response.StatusCode -eq 200
    } catch {
        return $false
    }
}

function Get-AppStatus {
    $process = Get-ServerProcess
    $owner = Get-PortOwner
    $running = [bool]($process -or $owner)
    $processId = $null
    if ($process) { $processId = $process.Id } elseif ($owner) { $processId = $owner }
    $healthy = $false
    if ($running) { $healthy = Test-ServerHealth }

    $dbPath = Join-Path $ProjectRoot 'data\learnova.db'
    $dbSize = $null
    $dbUpdated = $null
    if (Test-Path $dbPath) {
        $dbFile = Get-Item $dbPath
        $dbSize = [math]::Round($dbFile.Length / 1MB, 2)
        $dbUpdated = $dbFile.LastWriteTime
    }

    return [pscustomobject]@{
        Running          = $running
        ProcessId        = $processId
        Port             = (Get-ServerPort)
        PortListening    = [bool]$owner
        Healthy          = $healthy
        DatabasePath     = $dbPath
        DatabaseMB       = $dbSize
        DatabaseUpdated  = $dbUpdated
    }
}

function Show-Status {
    $status = Get-AppStatus
    if ($status.Running) {
        Write-Ui ("Server:    running (PID {0})" -f $status.ProcessId) 'Green'
    } else {
        Write-Ui 'Server:    stopped' 'Yellow'
    }
    if ($status.PortListening) {
        Write-Ui ("Port {0}:   listening" -f $status.Port) 'Green'
    } else {
        Write-Ui ("Port {0}:   free" -f $status.Port)
    }
    if ($status.Healthy) {
        Write-Ui 'Health:    OK' 'Green'
    } elseif ($status.Running) {
        Write-Ui 'Health:    not responding' 'Red'
    } else {
        Write-Ui 'Health:    -'
    }
    if ($status.DatabaseMB -ne $null) {
        Write-Ui ("Database:  {0} ({1} MB, updated {2})" -f $status.DatabasePath, $status.DatabaseMB, $status.DatabaseUpdated)
    } else {
        Write-Ui 'Database:  not created yet'
    }
}

# ---------------------------------------------------------------------------
# Actions
# ---------------------------------------------------------------------------

function Start-Server {
    $status = Get-AppStatus
    if ($status.Running) {
        Write-Ui "The server is already running (PID $($status.ProcessId))." 'Yellow'
        return
    }
    $node = Get-NodePath
    $tsx = 'node_modules\tsx\dist\cli.mjs'
    if (-not (Test-Path (Join-Path $ProjectRoot $tsx))) {
        Write-Ui 'Dependencies are missing. Run npm install first (needs internet once).' 'Red'
        return
    }

    $log = Join-Path $LogDir ("server-{0}.log" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
    $process = Start-Process -FilePath $node -ArgumentList @($tsx, 'server\index.ts') `
        -WorkingDirectory $ProjectRoot -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput $log -RedirectStandardError "$log.err"
    Set-Content -Path $PidFile -Value $process.Id
    Write-Ui "Starting Learnova (PID $($process.Id)) ..."

    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 500
        if (Test-ServerHealth) {
            Write-Ui "Learnova is running at http://localhost:$(Get-ServerPort)" 'Green'
            return
        }
        if ($process.HasExited) {
            Write-Ui "The server exited early (code $($process.ExitCode)). See $log" 'Red'
            return
        }
    }
    Write-Ui "The server did not answer yet. Check the log: $log" 'Yellow'
}

function Stop-Server {
    $targets = @()
    $process = Get-ServerProcess
    if ($process) { $targets += $process.Id }
    $owner = Get-PortOwner
    if ($owner) { $targets += $owner }
    $targets = @($targets | Sort-Object -Unique)

    if ($targets.Count -eq 0) {
        Write-Ui 'The server is not running.' 'Yellow'
        Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
        return
    }
    foreach ($target in $targets) {
        $candidate = Get-Process -Id $target -ErrorAction SilentlyContinue
        if ($candidate -and $candidate.ProcessName -eq 'node') {
            Stop-Process -Id $target -Force
            Write-Ui "Stopped PID $target." 'Green'
        }
    }
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
}

function Open-App {
    Start-Process "http://localhost:$(Get-ServerPort)"
}

function Open-Folder {
    param([string]$Path)
    if (-not (Test-Path $Path)) {
        Write-Ui "Folder not found: $Path" 'Red'
        return
    }
    Invoke-Item $Path
}

function Invoke-Npm {
    param([string[]]$NpmArgs)
    $npm = Get-NpmPath
    Push-Location $ProjectRoot
    try {
        & $npm @NpmArgs
        if ($LASTEXITCODE -ne 0) {
            Write-Ui "npm exited with code $LASTEXITCODE" 'Red'
        } else {
            Write-Ui 'Done.' 'Green'
        }
    } finally {
        Pop-Location
    }
}

function Backup-Database {
    $db = Join-Path $ProjectRoot 'data\learnova.db'
    if (-not (Test-Path $db)) {
        Write-Ui 'There is no database to back up yet.' 'Yellow'
        return
    }
    $dir = Join-Path $ProjectRoot 'backups'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $dest = Join-Path $dir ("learnova-{0}.db" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
    Copy-Item $db $dest
    foreach ($suffix in @('-wal', '-shm')) {
        if (Test-Path "$db$suffix") { Copy-Item "$db$suffix" "$dest$suffix" }
    }
    Write-Ui "Database backed up to $dest" 'Green'
    if ((Get-AppStatus).Running) {
        Write-Ui 'Note: the server was running, so the WAL files were copied too. Stop it for a fully consistent backup.' 'Yellow'
    }
}

function Show-ServerLog {
    $log = Get-ChildItem $LogDir -Filter 'server-*.log' -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $log) {
        Write-Ui 'No server log yet. Start the server first.' 'Yellow'
        return
    }
    Write-Ui "--- $($log.FullName) (last 40 lines) ---"
    Get-Content $log.FullName -Tail 40 | ForEach-Object { Write-Ui $_ }
}

function Reset-DemoData {
    if ((Get-AppStatus).Running) {
        Write-Ui 'Stop the server before resetting the database.' 'Red'
        return
    }
    $answer = Read-Host 'This deletes the database and recreates the demo data. Type YES to continue'
    if ($answer -ne 'YES') {
        Write-Ui 'Cancelled.' 'Yellow'
        return
    }
    Invoke-Npm @('run', 'seed:reset')
}

# ---------------------------------------------------------------------------
# Console menu
# ---------------------------------------------------------------------------

function Show-Menu {
    while ($true) {
        Write-Host ''
        Write-Host '============================================' -ForegroundColor Cyan
        Write-Host '  Learnova Manager' -ForegroundColor Cyan
        Write-Host '============================================' -ForegroundColor Cyan
        Show-Status
        Write-Host ''
        Write-Host '  1. Start server            2. Stop server'
        Write-Host '  3. Open app in browser     4. Refresh status'
        Write-Host '  5. Run tests               6. Build interface'
        Write-Host '  7. Seed database           8. Reset demo data'
        Write-Host '  9. Backup database        10. Open project folder'
        Write-Host ' 11. Open documents         12. Open data folder'
        Write-Host ' 13. Show server log        14. Open in GUI'
        Write-Host '  0. Exit'
        $choice = Read-Host 'Choose'
        switch ($choice) {
            '1'  { Start-Server }
            '2'  { Stop-Server }
            '3'  { Open-App }
            '4'  { }
            '5'  { Invoke-Npm @('test') }
            '6'  { Invoke-Npm @('run', 'build') }
            '7'  { Invoke-Npm @('run', 'seed') }
            '8'  { Reset-DemoData }
            '9'  { Backup-Database }
            '10' { Open-Folder $ProjectRoot }
            '11' { Open-Folder (Join-Path $ProjectRoot 'ksef') }
            '12' { Open-Folder (Join-Path $ProjectRoot 'data') }
            '13' { Show-ServerLog }
            '14' { Start-Gui; return }
            '0'  { return }
            default { Write-Host 'Unknown choice.' -ForegroundColor Yellow }
        }
    }
}

# ---------------------------------------------------------------------------
# GUI
# ---------------------------------------------------------------------------

function Start-GuiJob {
    param([string]$Title, [string[]]$NpmArgs)
    if ($script:GuiJob) {
        [void][System.Windows.Forms.MessageBox]::Show('A task is already running. Wait for it to finish.', 'Learnova', 'OK', 'Information')
        return
    }
    $npm = Get-NpmPath
    $log = Join-Path $LogDir ("{0}-{1}.log" -f ($Title -replace '[^A-Za-z0-9]+', '-'), (Get-Date -Format 'yyyyMMdd-HHmmss'))
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = $env:ComSpec
    $info.Arguments = '/d /c ""{0}" {1} > "{2}" 2>&1"' -f $npm, ($NpmArgs -join ' '), $log
    $info.WorkingDirectory = $ProjectRoot
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $process = [System.Diagnostics.Process]::Start($info)
    $script:GuiJob = [pscustomobject]@{ Process = $process; Log = $log; Title = $Title }
    Write-Ui "Started: $Title. The output appears here when it finishes." 'Cyan'
    $script:GuiTimer.Start()
}

function Update-GuiStatus {
    if (-not $script:GuiStatusServer) { return }
    $status = Get-AppStatus

    if ($status.Running) {
        $script:GuiStatusServer.Text = "Server: running (PID $($status.ProcessId))"
        $script:GuiStatusServer.ForeColor = [System.Drawing.Color]::DarkGreen
    } else {
        $script:GuiStatusServer.Text = 'Server: stopped'
        $script:GuiStatusServer.ForeColor = [System.Drawing.Color]::DimGray
    }

    if ($status.PortListening) {
        $script:GuiStatusPort.Text = "Port $($status.Port): listening"
        $script:GuiStatusPort.ForeColor = [System.Drawing.Color]::DarkGreen
    } else {
        $script:GuiStatusPort.Text = "Port $($status.Port): free"
        $script:GuiStatusPort.ForeColor = [System.Drawing.Color]::DimGray
    }

    if ($status.Healthy) {
        $script:GuiStatusHealth.Text = 'Health: OK'
        $script:GuiStatusHealth.ForeColor = [System.Drawing.Color]::DarkGreen
    } elseif ($status.Running) {
        $script:GuiStatusHealth.Text = 'Health: not responding'
        $script:GuiStatusHealth.ForeColor = [System.Drawing.Color]::Firebrick
    } else {
        $script:GuiStatusHealth.Text = 'Health: -'
        $script:GuiStatusHealth.ForeColor = [System.Drawing.Color]::DimGray
    }

    if ($status.DatabaseMB -ne $null) {
        $script:GuiStatusDb.Text = "Database: $($status.DatabaseMB) MB, updated $($status.DatabaseUpdated)"
        $script:GuiStatusDb.ForeColor = [System.Drawing.Color]::Black
    } else {
        $script:GuiStatusDb.Text = 'Database: not created yet'
        $script:GuiStatusDb.ForeColor = [System.Drawing.Color]::DimGray
    }
}

function Start-Gui {
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing

    $form = New-Object System.Windows.Forms.Form
    $form.Text = 'Learnova Manager'
    $form.Size = New-Object System.Drawing.Size(880, 640)
    $form.MinimumSize = New-Object System.Drawing.Size(720, 480)
    $form.StartPosition = 'CenterScreen'
    $form.Font = New-Object System.Drawing.Font('Segoe UI', 9)

    $grid = New-Object System.Windows.Forms.TableLayoutPanel
    $grid.Dock = 'Fill'
    $grid.ColumnCount = 1
    $grid.RowCount = 3
    [void]$grid.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle([System.Windows.Forms.SizeType]::Percent, 100)))
    [void]$grid.RowStyles.Add((New-Object System.Windows.Forms.RowStyle([System.Windows.Forms.SizeType]::Absolute, 108)))
    [void]$grid.RowStyles.Add((New-Object System.Windows.Forms.RowStyle([System.Windows.Forms.SizeType]::Absolute, 176)))
    [void]$grid.RowStyles.Add((New-Object System.Windows.Forms.RowStyle([System.Windows.Forms.SizeType]::Percent, 100)))

    # Status
    $statusBox = New-Object System.Windows.Forms.GroupBox
    $statusBox.Text = 'Status'
    $statusBox.Dock = 'Fill'
    $statusBox.Padding = New-Object System.Windows.Forms.Padding(10)
    $statusPanel = New-Object System.Windows.Forms.FlowLayoutPanel
    $statusPanel.Dock = 'Fill'
    $statusPanel.FlowDirection = 'TopDown'
    $statusPanel.WrapContents = $false
    $script:GuiStatusServer = New-Object System.Windows.Forms.Label
    $script:GuiStatusPort = New-Object System.Windows.Forms.Label
    $script:GuiStatusHealth = New-Object System.Windows.Forms.Label
    $script:GuiStatusDb = New-Object System.Windows.Forms.Label
    foreach ($label in @($script:GuiStatusServer, $script:GuiStatusPort, $script:GuiStatusHealth, $script:GuiStatusDb)) {
        $label.AutoSize = $true
        [void]$statusPanel.Controls.Add($label)
    }
    [void]$statusBox.Controls.Add($statusPanel)

    # Actions
    $actionsBox = New-Object System.Windows.Forms.GroupBox
    $actionsBox.Text = 'Actions'
    $actionsBox.Dock = 'Fill'
    $actionsPanel = New-Object System.Windows.Forms.FlowLayoutPanel
    $actionsPanel.Dock = 'Fill'
    $actionsPanel.Padding = New-Object System.Windows.Forms.Padding(8)
    $actionsPanel.AutoScroll = $true

    $buttons = @(
        @{ Text = 'Start server';    Action = { Start-Server } },
        @{ Text = 'Stop server';     Action = { Stop-Server } },
        @{ Text = 'Open app';        Action = { Open-App } },
        @{ Text = 'Refresh status';  Action = { Update-GuiStatus; Show-Status } },
        @{ Text = 'Run tests';       Action = { Start-GuiJob 'Tests' @('test') } },
        @{ Text = 'Build interface'; Action = { Start-GuiJob 'Build' @('run', 'build') } },
        @{ Text = 'Seed database';   Action = { Start-GuiJob 'Seed' @('run', 'seed') } },
        @{ Text = 'Reset demo data'; Action = {
                $answer = [System.Windows.Forms.MessageBox]::Show('Delete the database and recreate the demo data?', 'Learnova', 'YesNo', 'Warning')
                if ($answer -eq 'Yes') { Start-GuiJob 'Reset and seed' @('run', 'seed:reset') }
            } },
        @{ Text = 'Backup database'; Action = { Backup-Database } },
        @{ Text = 'Open project';    Action = { Open-Folder $ProjectRoot } },
        @{ Text = 'Open documents';  Action = { Open-Folder (Join-Path $ProjectRoot 'ksef') } },
        @{ Text = 'Open data';       Action = { Open-Folder (Join-Path $ProjectRoot 'data') } },
        @{ Text = 'Clear output';    Action = { $script:GuiOutput.Clear() } }
    )

    foreach ($spec in $buttons) {
        $button = New-Object System.Windows.Forms.Button
        $button.Text = $spec.Text
        $button.Size = New-Object System.Drawing.Size(132, 30)
        $button.Tag = $spec.Action
        $button.Add_Click({
            try {
                [System.Windows.Forms.Cursor]::Current = [System.Windows.Forms.Cursors]::WaitCursor
                & $this.Tag
            } catch {
                Write-Ui "ERROR: $($_.Exception.Message)" 'Red'
                [void][System.Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Learnova', 'OK', 'Error')
            } finally {
                [System.Windows.Forms.Cursor]::Current = [System.Windows.Forms.Cursors]::Default
                Update-GuiStatus
            }
        })
        [void]$actionsPanel.Controls.Add($button)
    }
    [void]$actionsBox.Controls.Add($actionsPanel)

    # Output
    $outputBox = New-Object System.Windows.Forms.GroupBox
    $outputBox.Text = 'Output'
    $outputBox.Dock = 'Fill'
    $outputBox.Padding = New-Object System.Windows.Forms.Padding(8)
    $script:GuiOutput = New-Object System.Windows.Forms.RichTextBox
    $script:GuiOutput.Dock = 'Fill'
    $script:GuiOutput.ReadOnly = $true
    $script:GuiOutput.BackColor = [System.Drawing.Color]::White
    $script:GuiOutput.Font = New-Object System.Drawing.Font('Consolas', 9)
    $script:GuiOutput.WordWrap = $false
    $script:GuiOutput.HideSelection = $false
    [void]$outputBox.Controls.Add($script:GuiOutput)

    [void]$grid.Controls.Add($statusBox, 0, 0)
    [void]$grid.Controls.Add($actionsBox, 0, 1)
    [void]$grid.Controls.Add($outputBox, 0, 2)
    $form.Controls.Add($grid)

    # Timer that collects the output of a background npm task.
    $script:GuiTimer = New-Object System.Windows.Forms.Timer
    $script:GuiTimer.Interval = 400
    $script:GuiTimer.Add_Tick({
        if (-not $script:GuiJob) { $script:GuiTimer.Stop(); return }
        if (-not $script:GuiJob.Process.HasExited) { return }
        $script:GuiTimer.Stop()
        $job = $script:GuiJob
        $script:GuiJob = $null
        $color = 'Red'
        if ($job.Process.ExitCode -eq 0) { $color = 'Green' }
        Write-Ui ''
        Write-Ui "=== $($job.Title) finished (exit code $($job.Process.ExitCode)) ===" $color
        if (Test-Path $job.Log) {
            Get-Content $job.Log | ForEach-Object { Write-Ui $_ }
        }
        Update-GuiStatus
    })

    $form.Add_FormClosing({
        param($sender, $eventArgs)
        if ($script:GuiJob) {
            $answer = [System.Windows.Forms.MessageBox]::Show('A task is still running. Stop it and close?', 'Learnova', 'YesNo', 'Warning')
            if ($answer -ne 'Yes') {
                $eventArgs.Cancel = $true
                return
            }
            & taskkill.exe /PID $script:GuiJob.Process.Id /T /F | Out-Null
        }
    })

    Write-Ui 'Learnova Manager ready.'
    Update-GuiStatus
    [void]$form.ShowDialog()
    $form.Dispose()
}

# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

if (-not $NoMenu) {
    if ($Gui) {
        Start-Gui
    } else {
        Show-Menu
    }
}
