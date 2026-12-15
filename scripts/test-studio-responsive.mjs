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
    import {ApplicationStatusForm} from './src/components/studio/application-status-form';
    createRoot(document.getElementById('root')).render(<main className="mx-auto max-w-4xl p-4"><h1>Aplikasi bidang</h1><ApplicationStatusForm field="usaha" enabled={true} version="2026-11-29T12:00:00Z" unitActive={true}/></main>);`, resolveDir:root, loader:'tsx' },
  bundle:true, write:false, jsx:'automatic', platform:'browser', alias:{'@':root+'/src'}, define:{'process.env.NODE_ENV':'"production"'},
  plugins:[{name:'studio-boundaries', setup(plugin) {
    plugin.onResolve({filter:/^(next\/link|next\/navigation|@\/app\/actions\/studio-applications|@\/app\/actions\/editor-media)$/}, args=>({path:args.path,namespace:'mock'}));
    plugin.onLoad({filter:/.*/,namespace:'mock'}, args=>({contents:args.path==='next/link' ? "import React from 'react'; export default function Link(props){return React.createElement('a',props);}" : args.path==='next/navigation' ? 'export const useRouter=()=>({refresh(){}});' : args.path==='@/app/actions/editor-media' ? 'export async function listEditorMedia(){return [];}' : 'export async function changeStudioApplicationStatus(){return {ok:false,message:"Kontrol pengujian; tidak ada penulisan database."};}', loader:'js',resolveDir:root}));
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
    await page.getByRole('button',{name:'Nonaktifkan aplikasi',exact:true}).click();
    await page.locator('[contenteditable="true"]').fill('Peninjauan layanan operasional');
    await page.getByLabel('Ketik usaha untuk konfirmasi').fill('usaha');
    assert.equal(await page.locator('form').evaluate(form=>form.checkValidity()),true);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Overflow at ${width}`);
    await page.getByRole('button',{name:'Simpan perubahan status',exact:true}).click();
    await page.getByRole('status').filter({hasText:'Kontrol pengujian'}).waitFor();
    console.log(`${width}px: Studio confirmation, validation, submit feedback, no overflow PASS`);
  }
  assert.deepEqual(errors,[]);
} finally {if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve));}
