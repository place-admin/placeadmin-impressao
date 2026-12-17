# PlaceAdmin Impressão

Programa de impressão do [PlaceAdmin](https://www.placeadmin.com.br). Esta é uma cópia modificada do
[QZ Tray](https://github.com/qzind/tray) 2.3.0, de QZ Industries, LLC, distribuída sob a mesma licença
**LGPL 2.1** ([LICENSE.txt](LICENSE.txt)). O ramo `placeadmin` parte da tag `v2.3.0` do QZ Tray. Todas as mudanças estão
nos commits deste ramo e marcadas com o comentário `PlaceAdmin` no código.

## O que o programa faz

Imprime as etiquetas e as notas do PlaceAdmin direto na impressora do computador, sem a janela de impressão do
navegador: ZPL cru na térmica, ou PDF em 10 x 15 e A4. O site do PlaceAdmin conversa com ele pelo `qz-tray.js`.

## O que mudou em relação ao QZ Tray 2.3.0

**Só imprime**
- Atende só as chamadas `printers.*`, `print` e `getVersion`. Arquivos, portas seriais, USB/HID, sockets de rede, rede e
  `websocket.stop` são recusados (`PrintSocketClient.isPrintingCall`).
- Padrões desligados (`ArgValue`): arquivos (`security.file.enabled`), impressão em endereço de rede
  (`security.print.tohost`), substituições locais (`security.substitutions.enable`) e os arquivos de demonstração. Dados
  por URL só em `https`.

**Confiança**
- Confia só na raiz do PlaceAdmin ([placeadmin/raiz-placeadmin-impressao.crt](placeadmin/raiz-placeadmin-impressao.crt)),
  que o build grava como `override.crt`. A raiz interna da QZ e a lista de revogação `crl.qz.io` ficam de fora.
- **Nunca abre janela de permissão.** Pedido assinado por um certificado emitido pela raiz do PlaceAdmin é atendido;
  qualquer outro é recusado sem perguntar nada.
- Aceita conexão só do site do PlaceAdmin (`security.wss.alloworigin`).

**Computador**
- Escuta só em `127.0.0.1`. No QZ original, a porta `ws://` não define o endereço e escuta em toda a rede.
- Não gera nem instala certificado no Windows (`certGen`) e não muda as configurações de Internet do usuário
  (`addUserSettings`). A conexão é `ws://127.0.0.1`, que o Chrome libera com a permissão "apps neste dispositivo".
- Sem passos de provisionamento na abertura.
- Portas próprias (18733, 18743, 18753, 18763) e pasta de dados própria (`placeadmin-impressao`): convive com o QZ Tray
  oficial (Bling, Olist) na mesma máquina.
- Não consulta a internet (versão nova, lista de revogação). A atualização vem pela Microsoft Store. A versão de teste
  se atualiza baixando e instalando de novo.
- A página local (`http://127.0.0.1:18733/`) mostra só o nome e a versão.

**Marca**
- Nome "PlaceAdmin Impressão", ícones, menu da bandeja, avisos e janela "Sobre" em português.
- Versão do programa em `Constants.PLACEADMIN_VERSION`; `Constants.VERSION` continua a do QZ Tray (o `qz-tray.js`
  conversa com ela).

## Build (Windows)

Requisitos: JDK 25 (Temurin), Apache Ant 1.10 e o `makeappx.exe` do pacote NuGet `Microsoft.Windows.SDK.BuildTools`.

```
set JAVA_HOME=<JDK 25>
set ANT_HOME=<Ant 1.10>
set MAKEAPPX=<...>\bin\10.0.28000.0\x64\makeappx.exe
node placeadmin/empacotar.cjs --identidade <Name do Partner Center> --publicador "CN=<Publisher do Partner Center>"
```

Saída em `out/placeadmin/`: o programa pronto (`imagem/PlaceAdminImpressao/PlaceAdminImpressao.exe`, com o Java reduzido
junto) e o pacote `PlaceAdminImpressao-<versão>.msix`, que a Microsoft Store assina ao publicar.

### Instalador da versão de teste

Enquanto o programa não está na Microsoft Store, a versão de teste sai num instalador feito com o
[NSIS](https://nsis.sourceforge.io) 3 (licença zlib), em
[placeadmin/instalador/PlaceAdminImpressao-teste.nsi](placeadmin/instalador/PlaceAdminImpressao-teste.nsi):

- instala só para o usuário, sem administrador, em `%LOCALAPPDATA%\Programs\PlaceAdminImpressao`;
- cria atalhos no menu Iniciar e na Inicialização do Windows (com `--honorautostart`, como o QZ Tray);
- reinstalar por cima atualiza;
- a desinstalação aparece em Configurações › Aplicativos como "PlaceAdmin Impressão (versão de teste)" e apaga também a
  pasta de dados.

```
set MAKENSIS=<NSIS 3>\makensis.exe
node placeadmin/empacotar.cjs --so-instalador
```

Com `MAKENSIS` definido, o build completo também gera o instalador. A saída é `out/placeadmin/PlaceAdminImpressao-teste-<versão>.exe`,
com o SHA-256 no fim do log. O instalador não tem assinatura digital, então o Windows avisa ao abrir. Ele é publicado
nas versões (Releases) deste repositório, com a tag `v<versão>-teste`.

Os ícones saem de `placeadmin/icones/gerar-icones.cjs` (SVG → PNG).

## Licença

LGPL 2.1, como o QZ Tray. O código-fonte desta cópia está neste repositório. Os avisos de direitos autorais do QZ Tray
ficam como estão.
