; Additions to the Windows installer, which electron-builder includes by this file's name.

!include LogicLib.nsh
!include WinVer.nsh

; Turn away a version of Windows that SpaceEye doesn't run on, before anything is changed.
;
; SpaceEye needs Windows 10 or later. Versions up to 1.2.1 ran on Windows 7 and 8, and installing
; this one over them there would replace an app that works with one that doesn't start.
; electron-builder's own check only turns away Windows Vista and earlier.
;
; This runs first of all when the installer starts. In a silent installation, which is how an
; installed copy runs the installer to update itself, there is no message: the installer just
; ends, with exit code 2.
!macro preInit
  !ifndef BUILD_UNINSTALLER
    ${IfNot} ${AtLeastWin10}
      MessageBox MB_OK|MB_ICONSTOP "SpaceEye ${VERSION} needs Windows 10 or later, so it can't be installed on this PC.$\r$\n$\r$\nIf you have an earlier version of SpaceEye, it has not been changed." /SD IDOK
      SetErrorLevel 2
      Quit
    ${EndIf}
  !endif
!macroend
