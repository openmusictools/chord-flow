Unicode true
Icon "src-tauri/icons/icon.ico"
UninstallIcon "src-tauri/icons/icon.ico"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
Name "Chord Flow ${VERSION}"
OutFile "downloads/Chord-Flow-Windows-x64-Compact.exe"
InstallDir "$LOCALAPPDATA\Programs\Chord Flow Compact"
BrandingText "OpenMusicTools | WebView2 required"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Chord Flow"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Chord Flow Compact Installer (WebView2 required)"
VIAddVersionKey "LegalCopyright" "OpenMusicTools"
Page components
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section "Chord Flow (requires Microsoft Edge WebView2)"
  SectionIn RO
  SetOutPath "$INSTDIR"
  File "/oname=Chord Flow.exe" "app.exe"
  WriteUninstaller "$INSTDIR\Uninstall Chord Flow.exe"
  CreateShortcut "$SMPROGRAMS\Chord Flow Compact.lnk" "$INSTDIR\Chord Flow.exe"
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\Chord Flow Compact.lnk"
  Delete "$INSTDIR\Chord Flow.exe"
  Delete "$INSTDIR\Uninstall Chord Flow.exe"
  RMDir "$INSTDIR"
SectionEnd
