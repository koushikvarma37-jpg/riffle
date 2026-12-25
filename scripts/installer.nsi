Unicode true
!include "MUI2.nsh"
Name "Riffle"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Riffle"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "Riffle"
VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "Riffle"
VIAddVersionKey "FileDescription" "Riffle installer"
VIAddVersionKey "FileVersion" "1.0.0"
VIAddVersionKey "LegalCopyright" "Koushik"
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Riffle.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Riffle"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\Riffle"

Section
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\Uninstall Riffle.exe"
  CreateShortCut "$SMPROGRAMS\Riffle.lnk" "$INSTDIR\Riffle.exe"
  CreateShortCut "$DESKTOP\Riffle.lnk" "$INSTDIR\Riffle.exe"
  WriteRegStr HKCU "${UN}" "DisplayName" "Riffle"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "${UN}" "Publisher" "Koushik"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\Riffle.exe"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall Riffle.exe"'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  ; Clips and the saved key live in AppData and are left alone.
  Delete "$DESKTOP\Riffle.lnk"
  Delete "$SMPROGRAMS\Riffle.lnk"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.*"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UN}"
SectionEnd
