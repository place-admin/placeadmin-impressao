; PlaceAdmin Impressão: instalador da VERSÃO DE TESTE (fora da Microsoft Store).
;
; Gerado pelo placeadmin/empacotar.cjs (passo 6), a partir do programa pronto do jpackage:
;   makensis /INPUTCHARSET UTF8 /DVERSAO=1.0.0 /DORIGEM=<imagem\PlaceAdminImpressao> /DSAIDA=<arquivo.exe>
;            /DICONE=<app.ico> PlaceAdminImpressao-teste.nsi
;
; - Instala só para o usuário, sem administrador, em %LOCALAPPDATA%\Programs\PlaceAdminImpressao.
; - Atalho no menu Iniciar e na Inicialização do Windows. O atalho da Inicialização passa --honorautostart, como o
;   instalador original do QZ Tray: a opção "iniciar com o Windows" do menu do programa continua valendo.
; - Reinstalar por cima atualiza: fecha o programa desta pasta (o Java roda num processo filho, por isso /T) e troca os
;   arquivos inteiros.
; - A desinstalação aparece em Configurações > Aplicativos como "PlaceAdmin Impressão (versão de teste)" e apaga também
;   a pasta de dados (%APPDATA%\placeadmin-impressao).
; - O instalador não tem assinatura digital: o Windows avisa ao abrir. A versão da Microsoft Store é assinada pela loja.

Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma
SetCompressorDictSize 64
RequestExecutionLevel user

!ifndef VERSAO
  !error "Passe /DVERSAO=x.y.z"
!endif
!ifndef ORIGEM
  !error "Passe /DORIGEM=<pasta do programa pronto>"
!endif
!ifndef SAIDA
  !error "Passe /DSAIDA=<arquivo .exe de saída>"
!endif
!ifndef ICONE
  !error "Passe /DICONE=<app.ico>"
!endif

!define NOME "PlaceAdmin Impressão"
!define NOME_TESTE "PlaceAdmin Impressão (versão de teste)"
!define EXE "PlaceAdminImpressao.exe"
!define DADOS "placeadmin-impressao"
!define CHAVE "Software\Microsoft\Windows\CurrentVersion\Uninstall\PlaceAdminImpressaoTeste"
!define SITE "https://www.placeadmin.com.br/app/impressao"
!define FONTE "https://github.com/Place-Admin/placeadmin-impressao"

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "FileFunc.nsh"

Name "${NOME_TESTE}"
OutFile "${SAIDA}"
; Pasta sem acento (o Java não se dá bem com qualquer caractere no caminho); o nome com acento fica nos atalhos.
InstallDir "$LOCALAPPDATA\Programs\PlaceAdminImpressao"
BrandingText "PlaceAdmin"
ShowInstDetails hide
ShowUninstDetails hide

VIProductVersion "${VERSAO}.0"
VIFileVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1046 "ProductName" "${NOME_TESTE}"
VIAddVersionKey /LANG=1046 "CompanyName" "PlaceAdmin"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do ${NOME_TESTE}"
VIAddVersionKey /LANG=1046 "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "ProductVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "LegalCopyright" "PlaceAdmin. Baseado no QZ Tray, de QZ Industries, LLC (LGPL 2.1)."

!define MUI_ICON "${ICONE}"
!define MUI_UNICON "${ICONE}"
!define MUI_ABORTWARNING

!define MUI_WELCOMEPAGE_TITLE "Instalar o ${NOME}"
!define MUI_WELCOMEPAGE_TEXT "Esta é a versão de teste do programa de impressão do PlaceAdmin. Ele fica num ícone perto do relógio e manda as etiquetas direto para a impressora, sem a janela do navegador.$\r$\n$\r$\nNão precisa de administrador e leva menos de um minuto.$\r$\n$\r$\nCódigo-fonte e licença (LGPL 2.1): ${FONTE}"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW BotaoInstalar
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "Pronto"
!define MUI_FINISHPAGE_TEXT "O ${NOME} está instalado. Ele abre sozinho com o Windows e fica no ícone perto do relógio.$\r$\n$\r$\nVolte ao PlaceAdmin, em Programa de impressão, e clique em Conectar."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o ${NOME} agora"
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "PortugueseBR"

; Na boas-vindas, o botão já diz "Instalar" (não há outra página antes da instalação).
Function BotaoInstalar
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:&Instalar"
FunctionEnd

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "O ${NOME} precisa do Windows 10 ou 11 de 64 bits."
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "O ${NOME} precisa do Windows 10 ou 11 de 64 bits."
    Abort
  ${EndIf}
FunctionEnd

; Fecha só o programa instalado nesta pasta (a versão da Microsoft Store tem o mesmo nome de arquivo e fica aberta).
!macro FecharPrograma
  nsExec::Exec `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process -Filter \"Name='${EXE}'\" | Where-Object { $$_.ExecutablePath -like '$INSTDIR\*' } | ForEach-Object { taskkill.exe /F /T /PID $$_.ProcessId }"`
  Pop $0
  Sleep 800
!macroend

Section "Programa"
  SetShellVarContext current
  !insertmacro FecharPrograma

  ; Troca os arquivos inteiros: a versão nova não herda arquivo velho.
  RMDir /r "$INSTDIR\app"
  RMDir /r "$INSTDIR\runtime"
  SetOutPath "$INSTDIR"
  File /r "${ORIGEM}\*.*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"

  CreateShortCut "$SMPROGRAMS\${NOME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  CreateShortCut "$SMSTARTUP\${NOME}.lnk" "$INSTDIR\${EXE}" "--honorautostart" "$INSTDIR\${EXE}" 0

  WriteRegStr HKCU "${CHAVE}" "DisplayName" "${NOME_TESTE}"
  WriteRegStr HKCU "${CHAVE}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${CHAVE}" "Publisher" "PlaceAdmin"
  WriteRegStr HKCU "${CHAVE}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${CHAVE}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${CHAVE}" "URLInfoAbout" "${SITE}"
  WriteRegStr HKCU "${CHAVE}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegStr HKCU "${CHAVE}" "QuietUninstallString" '"$INSTDIR\Desinstalar.exe" /S'
  WriteRegDWORD HKCU "${CHAVE}" "NoModify" 1
  WriteRegDWORD HKCU "${CHAVE}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${CHAVE}" "EstimatedSize" $0
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  !insertmacro FecharPrograma

  Delete "$SMPROGRAMS\${NOME}.lnk"
  Delete "$SMSTARTUP\${NOME}.lnk"
  ; Só o que o instalador pôs: nunca apagar a pasta inteira às cegas.
  RMDir /r "$INSTDIR\app"
  RMDir /r "$INSTDIR\runtime"
  Delete "$INSTDIR\${EXE}"
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir "$INSTDIR"
  RMDir /r "$APPDATA\${DADOS}"
  DeleteRegKey HKCU "${CHAVE}"
SectionEnd
