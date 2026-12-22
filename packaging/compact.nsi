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
!ifndef FILEVERSION
  !define FILEVERSION "${VERSION}.0"
!endif
VIProductVersion "${FILEVERSION}"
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
  File "onnxruntime.dll"
  FileOpen $0 "$INSTDIR\flow.installed" w
  FileClose $0
  WriteRegStr HKCU "Software\Classes\ChordFlowCompact.Audio" "" "Chord Flow Compact"
  WriteRegStr HKCU "Software\Classes\ChordFlowCompact.Audio\shell\open\command" "" '"$INSTDIR\Chord Flow.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\.wav\OpenWithProgids" "ChordFlowCompact.Audio" ""
  WriteRegStr HKCU "Software\Classes\.mp3\OpenWithProgids" "ChordFlowCompact.Audio" ""
  WriteRegStr HKCU "Software\Classes\.flac\OpenWithProgids" "ChordFlowCompact.Audio" ""
  WriteRegStr HKCU "Software\Classes\.m4a\OpenWithProgids" "ChordFlowCompact.Audio" ""
  WriteRegStr HKCU "Software\Classes\.opus\OpenWithProgids" "ChordFlowCompact.Audio" ""
  WriteRegStr HKCU "Software\Classes\.ogg\OpenWithProgids" "ChordFlowCompact.Audio" ""
  WriteUninstaller "$INSTDIR\Uninstall Chord Flow.exe"
  CreateShortcut "$SMPROGRAMS\Chord Flow Compact.lnk" "$INSTDIR\Chord Flow.exe"
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\Chord Flow Compact.lnk"
  Delete "$INSTDIR\flow.installed"
  Delete "$INSTDIR\onnxruntime.dll"
  DeleteRegValue HKCU "Software\Classes\.wav\OpenWithProgids" "ChordFlowCompact.Audio"
  DeleteRegValue HKCU "Software\Classes\.mp3\OpenWithProgids" "ChordFlowCompact.Audio"
  DeleteRegValue HKCU "Software\Classes\.flac\OpenWithProgids" "ChordFlowCompact.Audio"
  DeleteRegValue HKCU "Software\Classes\.m4a\OpenWithProgids" "ChordFlowCompact.Audio"
  DeleteRegValue HKCU "Software\Classes\.opus\OpenWithProgids" "ChordFlowCompact.Audio"
  DeleteRegValue HKCU "Software\Classes\.ogg\OpenWithProgids" "ChordFlowCompact.Audio"
  DeleteRegKey HKCU "Software\Classes\ChordFlowCompact.Audio"
  Delete "$INSTDIR\Chord Flow.exe"
  Delete "$INSTDIR\Uninstall Chord Flow.exe"
  RMDir "$INSTDIR"
SectionEnd
