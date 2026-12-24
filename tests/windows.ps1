Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class FlowWindow {
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hwnd);
}
'@

function Test-FlowWindow([string]$Exe, [switch]$Installed) {
    $proc = Start-Process $Exe -PassThru
    try {
        Start-Sleep -Seconds 8
        for ($i=0; $i -lt 100; $i++) {
            Start-Sleep -Milliseconds 200
            $proc.Refresh()
            if ($proc.HasExited) { throw "Exited on startup $Exe" }
            $window = $proc.MainWindowHandle
            if ($window -ne [IntPtr]::Zero -and [FlowWindow]::IsWindowVisible($window) -and $proc.Responding) { break }
        }
        if ($i -eq 100) { throw "No responding window for $Exe" }
        Write-Host "Visible $Exe PID=$($proc.Id) HWND=$window"
        if (!$proc.CloseMainWindow()) { throw "Close request failed" }
        if (!$Installed) {
            if (!$proc.WaitForExit(8000)) { throw "Portable app did not exit" }
            Write-Host 'Portable app exited'
            return
        }
        for ($i=0; $i -lt 40 -and [FlowWindow]::IsWindowVisible($window); $i++) { Start-Sleep -Milliseconds 200 }
        Start-Sleep -Seconds 2
        $proc.Refresh()
        Write-Host "After close PID=$($proc.Id) main=$($proc.MainWindowHandle) visible=$([FlowWindow]::IsWindowVisible($window))"
        if ($proc.HasExited) { throw "Installed process exited with code $($proc.ExitCode)" }
        if (![FlowWindow]::IsWindow($window)) { throw "Original window destroyed" }
        if ([FlowWindow]::IsWindowVisible($window)) { throw "Window still visible after close" }
        $second = Start-Process $Exe -PassThru
        if (!$second.WaitForExit(12000)) { throw "Second instance remained running" }
        for ($i=0; $i -lt 40 -and ![FlowWindow]::IsWindowVisible($window); $i++) { Start-Sleep -Milliseconds 200 }
        $proc.Refresh()
        if ($proc.HasExited -or $proc.MainWindowHandle -ne $window -or ![FlowWindow]::IsWindowVisible($window) -or !$proc.Responding) {
            throw "Original window did not return"
        }
        Write-Host "Restored original window PID=$($proc.Id) HWND=$window"
    } finally {
        if (!$proc.HasExited) { $proc.Kill(); $proc.WaitForExit() }
    }
}
