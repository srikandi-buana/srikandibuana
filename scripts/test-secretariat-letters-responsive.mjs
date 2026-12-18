// Optional isolated harness dependencies; see docs/TOPBAR-ACTION-DIRECTORY.md.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
const deps = createRequire(new URL('../.cache/responsive-test/package.json', import.meta.url));
const { build } = deps('esbuild');
const { chromium: playwright } = deps('playwright-core');
const chromiumModule = deps.resolve('@sparticuz/chromium');
const { default: chromium } = await import(pathToFileURL(chromiumModule).href);
import { readFileSync, readdirSync, mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';

const root = process.cwd();
// Minimal sandbox images may lack NSS. Use the browser package's own libraries.
if (process.platform === 'linux') {
  const libraryRoot = join(root, '.cache/responsive-test/al2023');
  if (!existsSync(join(libraryRoot, 'lib/libnspr4.so'))) {
    mkdirSync(libraryRoot, {recursive: true});
    const archive = join(root, '.cache/responsive-test/al2023.tar');
    writeFileSync(archive, brotliDecompressSync(readFileSync(join(dirname(chromiumModule), '../bin/al2023.tar.br'))));
    execFileSync('tar', ['-xf', archive, '-C', libraryRoot]);
  }
  process.env.LD_LIBRARY_PATH = join(libraryRoot, 'lib') + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
}
const bundle = await build({
  stdin: { contents: `import React from 'react'; import {createRoot} from 'react-dom/client';
    import {SuratClient} from './src/app/app/(area)/sekretariat/surat/surat-client';
    const rows=[{id:'10000000-0000-4000-8000-000000000001',version:'2026-11-29T12:00:00Z',reference_no:'REG-2026-000001',direction:'masuk',number:null,subject:'Undangan koordinasi desa',counterpart:'Pemerintah Desa',date:'2026-11-29',status:'baru',assignee:'Sekretaris',document_id:null}];
    createRoot(document.getElementById('root')).render(<main className="mx-auto max-w-6xl p-4"><SuratClient initialRows={rows} dispositions={{}} actorName="Sekretaris" canWrite={!location.search.includes('readonly')} canGenerateDocuments={true}/></main>);`, resolveDir:root, loader:'tsx' },
  bundle:true, write:false, jsx:'automatic', platform:'browser', alias:{'@':root+'/src'}, define:{'process.env.NODE_ENV':'"production"'},
  plugins:[{name:'letter-boundaries', setup(plugin) {
    plugin.onResolve({filter:/^(next\/link|@\/app\/actions\/secretariat-letters|@\/app\/actions\/secretariat-letter-corrections|@\/app\/actions\/secretariat-letter-dispositions|@\/app\/actions\/editor-media)$/}, args=>({path:args.path,namespace:'mock'}));
    plugin.onLoad({filter:/.*/,namespace:'mock'}, args=>({contents:args.path==='next/link' ? "import React from 'react'; export default function Link(props){return React.createElement('a',props);}" : "export async function registerSecretariatLetter(){}; export async function advanceSecretariatLetter(){}; export async function correctSecretariatLetter(){}; export async function disposeSecretariatLetter(){}; export async function progressSecretariatLetterDisposition(){}; export async function listEditorMedia(){return [];};",loader:'js',resolveDir:root}));
  }}],
});
const css = readdirSync(root+'/.next/static/chunks').filter(file=>file.endsWith('.css')).map(file=>readFileSync(root+'/.next/static/chunks/'+file,'utf8')).join('\n');
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text.replaceAll('</script>','<\\/script>')}</script></body></html>`;
const server=createServer((request,response)=>{response.setHeader('Content-Type','text/html');response.end(html);});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
  const page=await browser.newPage(); const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  for(const width of [320,360,390,640,768,1024,1440]) {
    await page.setViewportSize({width,height:900});
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.getByRole('button',{name:'Koreksi data',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Koreksi register surat',exact:true});
    await dialog.getByLabel('Nomor surat resmi').fill('001/SB/XI/2026');
    const alasan=dialog.locator('[contenteditable="true"]');
    await alasan.fill('Melengkapi nomor sesuai surat asli');
    // Regression: the shared modal must not steal focus after typing has begun.
    await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,60)));
    assert.equal(await alasan.textContent(),'Melengkapi nomor sesuai surat asli');
    assert.equal(await alasan.evaluate(el=>document.activeElement===el),true);
    assert.deepEqual(await dialog.locator('form').evaluate(form=>Array.from(form.elements).filter(input=>input.willValidate && !input.validity.valid).map(input=>({name:input.name,value:input.value,message:input.validationMessage}))),[]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Overflow at ${width}`);
    await page.getByRole('button',{name:'Tutup dialog'}).click();
    await page.getByLabel('Status surat',{exact:true}).selectOption('selesai');
    assert.equal(await page.getByRole('button',{name:'Koreksi data',exact:true}).count(),0);
    await page.getByLabel('Status surat',{exact:true}).selectOption('semua');
    await page.getByRole('button',{name:'Registrasi surat',exact:true}).click();
    const register=page.getByRole('dialog',{name:'Registrasi surat masuk',exact:true});
    await register.locator('[name="subject"]').fill('Surat undangan baru');
    await register.locator('[name="counterpart"]').fill('Pemerintah Desa');
    await register.locator('[name="letter_date"]').fill('2026-10-15');
    assert.equal(await register.locator('form').evaluate(form=>form.checkValidity()),true);
    await page.getByRole('button',{name:'Tutup dialog'}).click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Register overflow at ${width}`);
    console.log(`${width}px: letter cards/table, correction dialog, status filter and registration date PASS`);

  }
  await page.goto(`http://127.0.0.1:${server.address().port}/?readonly`);
  await page.getByRole('heading',{name:'Surat masuk & keluar'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Koreksi data',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Registrasi surat',exact:true}).count(),0);
  assert.deepEqual(errors,[]);
} finally {if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve));}
