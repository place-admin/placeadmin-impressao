// PlaceAdmin Impressão: build completo no Windows (programa pronto + pacote MSIX para a Microsoft Store + instalador da
// versão de teste).
//
//   node placeadmin/empacotar.cjs [--pular-ant] [--identidade <Name>] [--publicador "CN=..."] [--publicador-nome <nome>]
//   node placeadmin/empacotar.cjs --so-instalador      (só o instalador, a partir do programa pronto já gerado)
//
// Requisitos (variáveis de ambiente):
//   JAVA_HOME  JDK 25 (Temurin): compila e traz o jlink e o jpackage
//   ANT_HOME   Apache Ant 1.10 (ou "ant" no PATH)
//   MAKEAPPX   makeappx.exe do pacote NuGet Microsoft.Windows.SDK.BuildTools (bin\<versão>\x64\makeappx.exe)
//   MAKENSIS   makensis.exe do NSIS 3 (licença zlib), para o instalador da versão de teste. Sem ele, o passo 6 é pulado.
//
// Saída em out/placeadmin/:
//   imagem/PlaceAdminImpressao/PlaceAdminImpressao.exe   programa pronto, com o Java reduzido junto (sem instalar)
//   PlaceAdminImpressao-<versão>.msix                    pacote sem assinatura: a Microsoft Store assina ao publicar
//   PlaceAdminImpressao-teste-<versão>.exe               instalador da versão de teste (sem assinatura: o Windows avisa)
//
// --identidade e --publicador vêm do Partner Center (Identidade do produto). Os padrões servem só para testar.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'out', 'placeadmin');
const NAME = 'PlaceAdminImpressao';
const ROOT_CERT = path.join(__dirname, 'raiz-placeadmin-impressao.crt');

// Módulos do Java que o programa usa (jdeps do qz-tray.jar + acessibilidade, jcmd, zipfs e crypto.ec, como no QZ).
const MODULES = [
    'java.base', 'java.compiler', 'java.datatransfer', 'java.xml', 'java.prefs', 'java.desktop', 'java.instrument',
    'java.logging', 'java.management', 'java.security.sasl', 'java.naming', 'java.net.http', 'java.rmi', 'java.scripting',
    'java.security.jgss', 'java.transaction.xa', 'java.sql', 'jdk.accessibility', 'jdk.internal.jvmstat', 'jdk.attach',
    'jdk.internal.opt', 'jdk.zipfs', 'jdk.compiler', 'jdk.crypto.ec', 'jdk.internal.md', 'jdk.javadoc', 'jdk.jcmd', 'jdk.jfr',
    'jdk.jsobject', 'jdk.unsupported', 'jdk.unsupported.desktop', 'jdk.xml.dom',
];

function arg(name, fallback) {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : fallback;
}
const flag = (name) => process.argv.includes(`--${name}`);

function fail(message) {
    console.error(`✖ ${message}`);
    process.exit(1);
}

function run(cmd, args, opts = {}) {
    console.log(`\n› ${path.basename(cmd)} ${args.join(' ')}`);
    const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: ROOT, shell: opts.shell ?? false, env: process.env });
    if (r.status !== 0) fail(`${path.basename(cmd)} terminou com código ${r.status}`);
}

function rm(p) {
    fs.rmSync(p, { recursive: true, force: true });
}

function copyDir(from, to) {
    fs.cpSync(from, to, { recursive: true });
}

// ── Versão: a do programa (Constants.PLACEADMIN_VERSION). O MSIX pede 4 partes e a última é da loja (0).
const constants = fs.readFileSync(path.join(ROOT, 'src', 'qz', 'common', 'Constants.java'), 'utf8');
const version = /PLACEADMIN_VERSION = "(\d+\.\d+\.\d+)"/.exec(constants)?.[1];
if (!version) fail('PLACEADMIN_VERSION não encontrada em Constants.java');
const msixVersion = `${version}.0`;
const image = path.join(OUT, 'imagem');
const exe = path.join(image, NAME, `${NAME}.exe`);

// ── 6. Instalador da versão de teste (NSIS): por usuário, sem administrador, atalho na Inicialização do Windows.
function buildInstaller() {
    const makensis = process.env.MAKENSIS;
    if (!makensis || !fs.existsSync(makensis)) fail('MAKENSIS precisa apontar para o makensis.exe (NSIS 3).');
    if (!fs.existsSync(exe)) fail(`Falta o programa pronto em ${exe} (rode o build completo antes).`);
    // O LEIA-ME vai atualizado mesmo quando o programa pronto é de um build anterior (--so-instalador).
    fs.copyFileSync(path.join(__dirname, 'LEIA-ME-programa.txt'), path.join(image, NAME, 'app', 'LEIA-ME.txt'));
    const out = path.join(OUT, `${NAME}-teste-${version}.exe`);
    run(makensis, [
        '/V2', '/INPUTCHARSET', 'UTF8', `/DVERSAO=${version}`, `/DORIGEM=${path.join(image, NAME)}`, `/DSAIDA=${out}`,
        `/DICONE=${path.join(__dirname, 'icones', 'app.ico')}`, path.join(__dirname, 'instalador', 'PlaceAdminImpressao-teste.nsi'),
    ]);
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(out)).digest('hex');
    console.log(`\n✔ Instalador: ${out} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB)`);
    console.log(`  SHA-256: ${sha256}`);
}

if (flag('so-instalador')) {
    buildInstaller();
    process.exit(0);
}

const javaHome = process.env.JAVA_HOME;
if (!javaHome || !fs.existsSync(path.join(javaHome, 'bin', 'jpackage.exe'))) fail('JAVA_HOME precisa apontar para um JDK 25 (com jpackage).');
const makeappx = process.env.MAKEAPPX;
if (!makeappx || !fs.existsSync(makeappx)) fail('MAKEAPPX precisa apontar para o makeappx.exe (Microsoft.Windows.SDK.BuildTools).');
if (!fs.existsSync(ROOT_CERT)) fail(`Falta a raiz pública em ${ROOT_CERT}.`);

// ── 1. Compilar (ant distribute) com a raiz do PlaceAdmin como override.crt
if (!flag('pular-ant')) {
    const antHome = process.env.ANT_HOME;
    const ant = antHome ? path.join(antHome, 'bin', 'ant.bat') : 'ant';
    run(ant, ['distribute', `-Dauthcert.use=${ROOT_CERT}`, '-Ddist.minimal=true'], { shell: true });
}
const dist = path.join(ROOT, 'out', 'dist');
for (const f of ['qz-tray.jar', 'override.crt', 'libs']) {
    if (!fs.existsSync(path.join(dist, f))) fail(`Falta ${f} em out/dist (rode sem --pular-ant).`);
}
if (fs.readFileSync(path.join(dist, 'override.crt'), 'utf8').trim() !== fs.readFileSync(ROOT_CERT, 'utf8').trim()) {
    fail('O override.crt do build não é a raiz do PlaceAdmin.');
}

rm(OUT);
fs.mkdirSync(OUT, { recursive: true });

// ── 2. Entrada do jpackage: só o que o programa usa
const input = path.join(OUT, 'entrada');
fs.mkdirSync(input, { recursive: true });
for (const f of ['qz-tray.jar', 'override.crt', 'LICENSE.txt']) {
    if (fs.existsSync(path.join(dist, f))) fs.copyFileSync(path.join(dist, f), path.join(input, f));
}
copyDir(path.join(dist, 'libs'), path.join(input, 'libs'));
fs.copyFileSync(path.join(__dirname, 'LEIA-ME-programa.txt'), path.join(input, 'LEIA-ME.txt'));

// ── 3. Java reduzido (jlink)
const runtime = path.join(OUT, 'java');
run(path.join(javaHome, 'bin', 'jlink.exe'), [
    '--add-modules', MODULES.join(','), '--strip-debug', '--no-man-pages', '--no-header-files', '--compress=zip-6',
    '--output', runtime,
]);

// ── 4. Programa pronto (jpackage app-image): PlaceAdminImpressao.exe + app\ + runtime\
run(path.join(javaHome, 'bin', 'jpackage.exe'), [
    '--type', 'app-image', '--name', NAME, '--dest', image, '--input', input, '--main-jar', 'qz-tray.jar',
    '--runtime-image', runtime, '--icon', path.join(__dirname, 'icones', 'app.ico'), '--app-version', version,
    '--vendor', 'PlaceAdmin', '--description', 'PlaceAdmin Impressao', '--copyright', 'PlaceAdmin; baseado no QZ Tray (LGPL 2.1)',
    '--java-options', '-Dfile.encoding=UTF-8',
]);
if (!fs.existsSync(exe)) fail(`O jpackage não gerou ${exe}.`);

// ── 5. Pacote MSIX
const layout = path.join(OUT, 'msix');
copyDir(path.join(image, NAME), path.join(layout, NAME));
fs.mkdirSync(path.join(layout, 'Assets'), { recursive: true });
for (const f of ['Square44x44Logo.png', 'Square150x150Logo.png', 'StoreLogo.png']) {
    fs.copyFileSync(path.join(__dirname, 'icones', 'msix', f), path.join(layout, 'Assets', f));
}
const xmlEscape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const manifest = fs
    .readFileSync(path.join(__dirname, 'msix', 'AppxManifest.xml.in'), 'utf8')
    .replace('{{IDENTITY}}', xmlEscape(arg('identidade', 'PlaceAdmin.Impressao')))
    .replace('{{PUBLISHER}}', xmlEscape(arg('publicador', 'CN=PlaceAdmin')))
    .replace('{{PUBLISHER_DISPLAY}}', xmlEscape(arg('publicador-nome', 'PlaceAdmin')))
    .replace('{{VERSION}}', msixVersion);
fs.writeFileSync(path.join(layout, 'AppxManifest.xml'), manifest);
const msix = path.join(OUT, `${NAME}-${version}.msix`);
run(makeappx, ['pack', '/d', layout, '/p', msix, '/o']);

console.log(`\n✔ Programa: ${exe}`);
console.log(`✔ Pacote:   ${msix} (sem assinatura; a Microsoft Store assina ao publicar)`);

if (process.env.MAKENSIS) buildInstaller();
else console.log('• Instalador da versão de teste pulado (defina MAKENSIS para gerá-lo).');
