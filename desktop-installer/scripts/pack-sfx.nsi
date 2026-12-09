Unicode True
Name "Sun City - Developer Feedback Installer"
OutFile "..\..\desktop\release-upload\SunCity-Installer-v1.0.8.exe"
Icon "..\src-tauri\icons\icon.ico"
RequestExecutionLevel user
SilentInstall silent
SetCompressor /SOLID lzma

Section "RunInstaller"
  SetOutPath "$TEMP\SunCitySetup_v108"
  File "..\src-tauri\target\release\suncity-installer.exe"
  File "..\src-tauri\target\release\WebView2Loader.dll"
  ExecWait '"$TEMP\SunCitySetup_v108\suncity-installer.exe"'
  SetOutPath "$TEMP"
  RMDir /r "$TEMP\SunCitySetup_v108"
SectionEnd
