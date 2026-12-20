Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
Name "Chord Flow ${VERSION}"
OutFile "downloads/Chord-Flow-Windows-x64-Compact.exe"
InstallDir "$LOCALAPPDATA\Programs\Chord Flow Compact"
BrandingText "OpenMusicTools | WebView2 required"
Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section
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
