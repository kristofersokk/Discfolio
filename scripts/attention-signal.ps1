# Full-screen signal for scripts/attention-signal.mjs: a steady amber window
# with large text, silent. A click or a key closes it, and it closes itself
# after 30 minutes. Only one shows at a time. The reason comes as UTF-8
# base64 in -ReasonBase64 (see windowsSignalCommand).
param([string]$ReasonBase64)

$created = $false
$mutex = [System.Threading.Mutex]::new($true, 'Local\ClaudeAttentionSignal', [ref]$created)
if (-not $created) { exit }

Add-Type -AssemblyName System.Windows.Forms, System.Drawing

$reason = $null
if ($ReasonBase64) {
    try { $reason = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($ReasonBase64)) } catch {}
}
if (-not $reason) { $reason = 'Claude needs your input' }

$amber = [System.Drawing.Color]::FromArgb(255, 245, 180, 0)
$ink = [System.Drawing.Color]::FromArgb(255, 20, 20, 20)

$form = New-Object System.Windows.Forms.Form
$form.FormBorderStyle = 'None'
$form.WindowState = 'Maximized'
$form.TopMost = $true
$form.ShowInTaskbar = $true
$form.Text = 'Claude needs you'
$form.BackColor = $amber
$form.KeyPreview = $true

$title = New-Object System.Windows.Forms.Label
$title.Text = 'CLAUDE NEEDS YOU'
$title.Font = New-Object System.Drawing.Font('Segoe UI', 110, [System.Drawing.FontStyle]::Bold)
$title.ForeColor = $ink
$title.Dock = 'Fill'
$title.TextAlign = 'MiddleCenter'

$detail = New-Object System.Windows.Forms.Label
$detail.Text = "$reason`n`nClick or press any key to close"
$detail.Font = New-Object System.Drawing.Font('Segoe UI', 32)
$detail.ForeColor = $ink
$detail.Dock = 'Bottom'
$detail.Height = 300
$detail.TextAlign = 'TopCenter'

$form.Controls.Add($title)
$form.Controls.Add($detail)

$close = { $form.Close() }
$form.Add_Click($close)
$title.Add_Click($close)
$detail.Add_Click($close)
$form.Add_KeyDown($close)

# Close by itself after 30 minutes.
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 30 * 60 * 1000
$timer.Add_Tick({ $form.Close() })
$form.Add_Shown({
    $form.Activate()
    $timer.Start()
})

[System.Windows.Forms.Application]::Run($form)
$timer.Dispose()
$mutex.ReleaseMutex()
