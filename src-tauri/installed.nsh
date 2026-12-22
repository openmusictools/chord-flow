!macro NSIS_HOOK_POSTINSTALL
 FileOpen $0 "$INSTDIR\flow.installed" w
 FileClose $0
!macroend
!macro NSIS_HOOK_PREUNINSTALL
 Delete "$INSTDIR\flow.installed"
!macroend
