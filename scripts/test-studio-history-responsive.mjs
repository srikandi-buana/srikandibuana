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
  stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';
   import {ConfigHistory} from './src/components/studio/config-history';
   import {parseHistoryFilter} from './src/lib/studio-history-schema';
   const params=Object.fromEntries(new URLSearchParams(location.search));
   const parsed=parseHistoryFilter(params),filter=parsed.filter;
   const events=Array.from({length:25},(_,i)=>({id:'30000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),action:'design_theme.settings.updated',actor_ref:i?'00000001':null,occurred_at:'2026-11-29T10:00:00.123456Z',display_time:'29 Nov 2026, 17:00:00'}));
   const result={filter,events:params.empty||params.unavailable||parsed.error?[]:events,error:parsed.error,unavailable:!!params.unavailable,nextCursor:params.empty||params.unavailable||parsed.error?null:'2026-11-29T10:00:00.123456Z|30000000-0000-4000-8000-000000000025'};
   const appRoot=createRoot(document.getElementById('root'));window.__unmountHistory=()=>appRoot.unmount();appRoot.render(<main className="mx-auto max-w-6xl p-4"><ConfigHistory result={result}/></main>);`,resolveDir:root,loader:'tsx'},
  bundle:true,write:false,jsx:'automatic',platform:'browser',alias:{'@':root+'/src'},
  // The standalone page exercises client interactions only; keep optional
  // Next server tracing and Node-only transports out of this browser bundle.
  external:['node:*','os','crypto','stream','@opentelemetry/*','postgres','@neondatabase/*'],
  define:{'process.env.NODE_ENV':'"production"'},banner:{js:'var process={env:{NODE_ENV:"production"}};var __dirname="/";'},
  plugins:[{name:'history-boundaries',setup(plugin){
   // Never pull Next's server-side package internals into this standalone browser page.
   plugin.onResolve({filter:/^next\/link$/},args=>({path:args.path,namespace:'mock'}));
   // Next.js treats this marker package as a build-time boundary, but it is not
   // installed in the isolated browser harness; no server modules execute here.
   plugin.onResolve({filter:/^server-only$/},()=>({path:'server-only',namespace:'mock'}));
   plugin.onLoad({filter:/^server-only$/,namespace:'mock'},()=>({contents:'',loader:'js'}));
   // Client UI consumes only type shapes from these server modules. Keep their
   // database/auth imports outside this isolated browser bundle even if esbuild
   // resolves the aliased type-only imports before erasing them.
   plugin.onResolve({filter:/studio-history(?:\.ts)?$/},()=>({path:'studio-history-types',namespace:'mock'}));
   plugin.onResolve({filter:/(^|\/)session(?:\.ts)?$/},()=>({path:'session-types',namespace:'mock'}));
   plugin.onResolve({filter:/(^|\/)db(?:\.ts)?$/},()=>({path:'db-types',namespace:'mock'}));
   plugin.onLoad({filter:/^(studio-history|session|db)-types$/,namespace:'mock'},()=>({contents:'export const requireIdentity=async()=>({});export const requireRoles=async()=>({});export const getIdentity=async()=>({});export const getV9Sql=()=>{};export const rowsFromResult=()=>[];',loader:'js'}));
   plugin.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:"import React from 'react';export default function Link(props){return React.createElement('a',props);}",loader:'js',resolveDir:root}));
  }}],
});
const css = readdirSync(root+'/.next/static/chunks').filter(file=>file.endsWith('.css')).map(file=>readFileSync(root+'/.next/static/chunks/'+file,'utf8')).join('\n');
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text.replaceAll('</script>','<\\/script>')}</script></body></html>`;
const server=createServer((request,response)=>{response.setHeader('Content-Type','text/html');response.end(html);});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
  const page=await browser.newPage(); const errors=[],browserDiagnostics=[];
  page.on('pageerror',error=>{errors.push(error.message);browserDiagnostics.push('pageerror: '+error.message);});
  page.on('console',message=>{if(message.type()==='error')browserDiagnostics.push('console: '+message.text());});
  page.on('requestfailed',request=>browserDiagnostics.push('request failed: '+request.url()+' '+request.failure()?.errorText));
  await page.addInitScript(()=>{
   window.__csvCreated=0;window.__csvRevoked=0;
   const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
   URL.createObjectURL=blob=>{window.__csvCreated++;return create(blob);};
   URL.revokeObjectURL=url=>{window.__csvRevoked++;return revoke(url);};
  });
  let exportMode='ok',exportRequests=0,releaseDelayed;
  await page.route('**/studio/rilis/ekspor?**',async route=>{
   exportRequests++;
   const url=new URL(route.request().url());
   assert.equal(url.searchParams.get('kind'),'theme');assert.equal(url.searchParams.get('from'),'2026-11-01');assert.equal(url.searchParams.get('to'),'2026-11-29');assert.equal(url.searchParams.has('cursor'),false);
   if(exportMode==='delayed'){await new Promise(resolve=>{releaseDelayed=resolve;});try{await route.fulfill({status:503,body:'late failure'});}catch{/* Browser canceled this intercepted request. */}return;}
   if(exportMode==='network'){await route.abort('failed');return;}
   if(exportMode==='redirect'){await route.fulfill({status:302,headers:{Location:'/login-expired'}});return;}
   if(exportMode==='empty'||exportMode==='oversized'){await route.fulfill({status:200,contentType:'text/csv',body:exportMode==='empty'?'':'x'.repeat(2*1024*1024+1)});return;}
   if(exportMode==='html'){await route.fulfill({status:200,contentType:'text/html',body:'<p>fixture-private-provider-error</p>'});return;}
   if(/^\d+$/.test(exportMode)){await route.fulfill({status:Number(exportMode),contentType:'application/json',body:'{"error":"fixture-private-provider-error"}'});return;}
   await route.fulfill({status:200,headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="untrusted-filename.csv"','X-Export-Row-Count':'1'},body:'"Referensi audit"\r\n"uji"\r\n'});
  });
  for(const width of [320,390,768,1200]){
   await page.setViewportSize({width,height:900});
   await page.goto(`http://127.0.0.1:${server.address().port}/studio/rilis`);
   try{await page.getByRole('heading',{name:'Riwayat perubahan konfigurasi'}).waitFor({timeout:10000});}
   catch(error){console.error('Studio history browser diagnostics:',JSON.stringify({url:page.url(),errors,browserDiagnostics,body:(await page.locator('body').innerText().catch(()=>'' )).slice(0,1200)}));throw error;}
   await page.waitForFunction(() => document.querySelectorAll('#riwayat-konfigurasi li').length === 25);
   assert.equal(await page.getByRole('listitem').count(),25);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width);
   assert.ok(await page.getByText('Akun tidak tercatat / sudah dihapus',{exact:false}).count());
   await page.getByLabel('Jenis konfigurasi',{exact:true}).selectOption('theme');
   await page.getByLabel('Dari tanggal',{exact:true}).fill('2026-11-01');await page.getByLabel('Sampai tanggal',{exact:true}).fill('2026-11-29');
   await page.getByRole('button',{name:'Terapkan filter'}).click();
   await page.waitForURL(url=>url.searchParams.get('kind')==='theme');
   const older=page.getByRole('link',{name:'Catatan lebih lama'});const href=await older.getAttribute('href');
   assert.ok(href.includes('kind=theme')&&href.includes('from=2026-11-01')&&href.includes('cursor='));
   await older.click();await page.getByRole('link',{name:'Kembali ke awal'}).waitFor();
   await page.getByRole('link',{name:'Kembali ke awal'}).click();await page.waitForURL(url=>!url.searchParams.has('cursor'));
   await page.getByLabel('Jenis untuk ekspor',{exact:true}).selectOption('theme');
   await page.getByLabel('Ekspor dari tanggal',{exact:true}).fill('');
   assert.equal(await page.getByRole('button',{name:'Unduh CSV'}).evaluate(button=>button.form.checkValidity()),false);
   await page.getByLabel('Ekspor dari tanggal',{exact:true}).fill('2026-11-01');
   await page.getByLabel('Ekspor sampai tanggal',{exact:true}).fill('2026-11-29');
   const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Unduh CSV'}).click()]);
   assert.equal(download.suggestedFilename(),'riwayat-konfigurasi-2026-11-01-2026-11-29.csv');
   await page.getByRole('status').waitFor();
   assert.match(await page.getByRole('status').innerText(),/Periksa unduhan browser/);
   await page.getByRole('link',{name:'Reset filter'}).click();await page.waitForURL(url=>!url.search);
   console.log(width+'px: 25 audit records, responsive filters, next/first/reset navigation PASS');
  }
  await page.goto(`http://127.0.0.1:${server.address().port}/studio/rilis`);
  await page.getByLabel('Jenis untuk ekspor',{exact:true}).selectOption('theme');
  await page.getByLabel('Ekspor dari tanggal',{exact:true}).fill('2026-11-01');
  await page.getByLabel('Ekspor sampai tanggal',{exact:true}).fill('2026-11-29');
  const startingUrl=page.url();
  for(const [mode,message] of [['422',/500 catatan/],['503',/belum tersedia/],['403',/tidak diizinkan/],['network',/jaringan/],['html',/bukan CSV/],['redirect',/Sesi Anda sudah berakhir/],['empty',/tidak berisi header/],['oversized',/melampaui batas aman/]]){
   exportMode=mode;await page.getByRole('button',{name:'Unduh CSV',exact:true}).click();await page.getByRole('alert').waitFor();
   assert.match(await page.getByRole('alert').innerText(),message);
   assert.ok(!(await page.locator('body').innerText()).includes('fixture-private-provider-error'));
   assert.equal(page.url(),startingUrl,'Errors must stay in Studio');
   assert.equal(await page.getByLabel('Ekspor dari tanggal',{exact:true}).inputValue(),'2026-11-01');
  }
  const beforeInvalid=exportRequests;
  await page.getByLabel('Ekspor sampai tanggal',{exact:true}).fill('2026-12-29');
  await page.getByRole('button',{name:'Unduh CSV',exact:true}).click();await page.getByRole('alert').waitFor();
  assert.match(await page.getByRole('alert').innerText(),/31 hari/);assert.equal(exportRequests,beforeInvalid);
  await page.getByLabel('Ekspor sampai tanggal',{exact:true}).fill('2026-11-29');
  exportMode='delayed';await page.getByRole('button',{name:'Unduh CSV',exact:true}).click();
  await page.getByRole('button',{name:'Batalkan unduhan',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Menyiapkan CSV…',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:'Batalkan unduhan',exact:true}).click();
  assert.match(await page.getByRole('status').innerText(),/dibatalkan di browser/);
  exportMode='ok';const [retry]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Unduh CSV',exact:true}).click()]);
  assert.equal(retry.suggestedFilename(),'riwayat-konfigurasi-2026-11-01-2026-11-29.csv');
  releaseDelayed?.();await page.getByRole('status').waitFor();assert.match(await page.getByRole('status').innerText(),/File CSV disiapkan/);
  await page.evaluate(()=>window.__unmountHistory());
  await page.waitForFunction(()=>window.__csvCreated>0&&window.__csvCreated===window.__csvRevoked);
  console.log('CSV inline UX: overflow/service/role/network/HTML/redirect/empty/size errors, filter preservation, range validation, cancellation, retry and URL cleanup PASS');
  await page.goto(`http://127.0.0.1:${server.address().port}/studio/rilis?unavailable=1`);await page.getByRole('alert').waitFor();
  assert.match(await page.getByRole('alert').innerText(),/bukan riwayat kosong/);
  assert.equal(await page.getByRole('button',{name:'Unduh CSV'}).isDisabled(),true);
  await page.goto(`http://127.0.0.1:${server.address().port}/studio/rilis?empty=1`);await page.getByText('Belum ada catatan yang cocok',{exact:false}).waitFor();assert.equal(await page.getByRole('alert').count(),0);
  await page.goto(`http://127.0.0.1:${server.address().port}/studio/rilis?cursor=bad`);await page.getByRole('alert').waitFor();assert.equal(await page.getByRole('link',{name:'Catatan lebih lama'}).count(),0);
  assert.deepEqual(errors,[]);

} finally {if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve));}
