; Added to the Windows installer. With this, "winget uninstall" and Windows itself can remove Hakobune without asking.
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "${UNINSTKEY}" "QuietUninstallString" "$\"$INSTDIR\uninstall.exe$\" /S"
!macroend
