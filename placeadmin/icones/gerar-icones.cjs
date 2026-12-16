// PlaceAdmin Impressão: gera os ícones da bandeja, do "Sobre", do pacote MSIX e do .exe a partir dos SVGs abaixo.
// Os PNGs gerados ficam no repositório; rode só quando mudar o desenho:
//   set PUPPETEER_CORE=<pasta>\node_modules\puppeteer-core
//   set CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe
//   node placeadmin/icones/gerar-icones.cjs
'use strict';
const fs = require('fs');
const path = require('path');

const puppeteer = require(process.env.PUPPETEER_CORE || 'puppeteer-core');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ROOT = path.resolve(__dirname, '..', '..');
const TRAY_DIR = path.join(ROOT, 'src', 'qz', 'ui', 'resources');
const OUT_DIR = path.join(__dirname); // placeadmin/icones

// As três barras do logo do PlaceAdmin (viewBox 48x48). Cor por estado da bandeja.
function bars(top, bottom, id) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
  <defs><linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
  <rect x="5" y="27" width="11" height="17" rx="3.5" fill="url(#g${id})"/>
  <rect x="18.5" y="17" width="11" height="27" rx="3.5" fill="url(#g${id})"/>
  <rect x="32" y="4" width="11" height="40" rx="3.5" fill="url(#g${id})"/>
</svg>`;
}

const STATES = {
    default: bars('#2FB4FF', '#1268F0', 'd'), // pronto
    warning: bars('#FBBF24', '#D97706', 'w'), // atenção
    danger: bars('#F87171', '#DC2626', 'x'), // parado / iniciando
    mask: bars('#000000', '#000000', 'm'), // macOS (modelo)
};
const TRAY_SIZES = [16, 20, 24, 32, 40, 48];

function page(svg, w, h, padding) {
    return `<!doctype html><html><head><style>html,body{margin:0;background:transparent}
div{width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:${padding}px}
svg{width:100%;height:100%}</style></head><body><div>${svg}</div></body></html>`;
}

function banner() {
    return `<!doctype html><html><head><style>html,body{margin:0;background:transparent}
div{width:320px;height:130px;display:flex;align-items:center;gap:16px;padding:0 20px;box-sizing:border-box;font-family:'Segoe UI',Arial,sans-serif}
svg{width:72px;height:72px;flex:none} b{display:block;font-size:26px;color:#1f2937;line-height:1.1} span{font-size:17px;color:#475569}</style></head>
<body><div>${STATES.default}<p><b>PlaceAdmin</b><span>Impress&atilde;o</span></p></div></body></html>`;
}

/** .ico com entradas PNG (aceito pelo Windows desde o Vista). */
function writeIco(file, pngs) {
    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(pngs.length, 4);
    const entries = [];
    let offset = 6 + 16 * pngs.length;
    for (const { size, data } of pngs) {
        const e = Buffer.alloc(16);
        e.writeUInt8(size >= 256 ? 0 : size, 0);
        e.writeUInt8(size >= 256 ? 0 : size, 1);
        e.writeUInt8(0, 2);
        e.writeUInt8(0, 3);
        e.writeUInt16LE(1, 4);
        e.writeUInt16LE(32, 6);
        e.writeUInt32LE(data.length, 8);
        e.writeUInt32LE(offset, 12);
        offset += data.length;
        entries.push(e);
    }
    fs.writeFileSync(file, Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]));
}

(async () => {
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
    const tab = await browser.newPage();
    async function shot(html, w, h) {
        await tab.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
        await tab.setContent(html);
        return tab.screenshot({ omitBackground: true, type: 'png', clip: { x: 0, y: 0, width: w, height: h } });
    }

    // Bandeja: qz-<estado>.png (16) e qz-<estado>-<n>.png. O padding pequeno mantém as barras grandes no tamanho 16.
    for (const [state, svg] of Object.entries(STATES)) {
        for (const size of TRAY_SIZES) {
            const png = await shot(page(svg, size, size, Math.max(0, Math.round(size / 24))), size, size);
            fs.writeFileSync(path.join(TRAY_DIR, size === 16 ? `qz-${state}.png` : `qz-${state}-${size}.png`), png);
        }
    }
    // "Sobre" e faixa
    fs.writeFileSync(path.join(TRAY_DIR, 'qz-logo.png'), await shot(page(STATES.default, 260, 260, 30), 260, 260));
    fs.writeFileSync(path.join(TRAY_DIR, 'qz-banner.png'), await shot(banner(), 320, 130));

    // Pacote MSIX (Assets) e .exe (app.ico)
    const assets = path.join(OUT_DIR, 'msix');
    fs.mkdirSync(assets, { recursive: true });
    const tiles = { 'Square44x44Logo.png': 44, 'Square150x150Logo.png': 150, 'StoreLogo.png': 50 };
    for (const [name, size] of Object.entries(tiles)) {
        fs.writeFileSync(path.join(assets, name), await shot(page(STATES.default, size, size, Math.round(size / 10)), size, size));
    }
    const icoPngs = [];
    for (const size of [16, 24, 32, 48, 64, 128, 256]) {
        icoPngs.push({ size, data: await shot(page(STATES.default, size, size, Math.round(size / 16)), size, size) });
    }
    writeIco(path.join(OUT_DIR, 'app.ico'), icoPngs);
    for (const [state, svg] of Object.entries(STATES)) fs.writeFileSync(path.join(OUT_DIR, `barras-${state}.svg`), svg);

    await browser.close();
    console.log('ícones gerados');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
