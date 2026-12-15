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
   import {LauncherLayoutEditor} from './src/components/studio/launcher-layout-editor';
   import {DashboardLayoutEditor} from './src/components/studio/dashboard-layout-editor';
   import {LauncherWidgetGrid} from './src/components/launcher-widget-grid';
   import {normalizeLauncherLayout} from './src/lib/launcher-layout-schema';
   import {dashboardLayoutDomains,DASHBOARD_ROLE_OPTIONS} from './src/lib/dashboard-layout-schema';
   const settings=normalizeLauncherLayout(null);
   const stored={'pengurus|':{revision:2,columns:2,order:['tasks','pengajuan-menunggu','kustom-abc'],customWidgets:[{id:'kustom-abc',label:'Buku Panduan',description:'Panduan operasional',href:'/app/berkas'}]}};
   createRoot(document.getElementById('root')).render(<main className="mx-auto max-w-6xl p-4"><DashboardLayoutEditor domains={dashboardLayoutDomains()} roles={DASHBOARD_ROLE_OPTIONS} layouts={stored} legacy={{columns:settings.columns,order:[...settings.order]}} available={!location.search.includes('unavailable')}/><LauncherLayoutEditor settings={settings} available={!location.search.includes('unavailable')}/><div aria-label="Grid widget nyata"><LauncherWidgetGrid settings={{...settings,order:[...settings.order].reverse()}} widgets={{directory:<a href="#apps">Aplikasi</a>,tasks:<a href="#tasks">Tugas</a>,fields:null,agenda:<a href="#agenda">Agenda</a>,approvals:null,notifications:<a href="#notifications">Notifikasi</a>}}/></div></main>);`,resolveDir:root,loader:'tsx'},
  bundle:true,write:false,jsx:'automatic',platform:'browser',alias:{'@':root+'/src'},define:{'process.env.NODE_ENV':'"production"'},
  plugins:[{name:'launcher-boundaries',setup(plugin){
   plugin.onResolve({filter:/^(next\/navigation|@\/app\/actions\/launcher-layout|@\/app\/actions\/dashboard-layouts)$/},args=>({path:args.path,namespace:'stub'}));
   plugin.onLoad({filter:/.*/,namespace:'stub'},args=>({contents:args.path==='next/navigation'?`const router={refresh(){}};export const useRouter=()=>router;`:args.path==='@/app/actions/launcher-layout'?`export async function saveLauncherLayout(previous,form){window.__launcherSaved=Object.fromEntries(form);return {ok:true,message:'Layout tersimpan.',revision:Number(form.get('revision'))+1};}`:`export async function saveDashboardLayout(previous,form){window.__dashSaved=Object.fromEntries(form);return {ok:true,message:'Tata letak tersimpan.',revision:Number(form.get('revision'))+1};}
export async function hapusLayoutDashboard(){return {ok:true,message:'Tata letak terhapus.',revision:0};}`,loader:'js'}));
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
  for(const width of [320,390,768,1200]){
   await page.setViewportSize({width,height:1000});await page.goto(`http://127.0.0.1:${server.address().port}/studio/dashboard`);
   const list=page.getByRole('list',{name:'Urutan widget Beranda',exact:true});
   await page.getByRole('heading',{name:'Layout widget Beranda Aplikasi'}).waitFor();
   assert.equal(await list.getByRole('button',{name:'Naikkan Persetujuan',exact:true}).isDisabled(),true);
   await list.getByRole('button',{name:'Naikkan Tugas',exact:true}).click();
   assert.match(await list.getByRole('listitem').first().innerText(),/Tugas/);
   await page.getByLabel('Kolom desktop',{exact:true}).selectOption('1');
   let layout=JSON.parse(await page.locator('[aria-labelledby="launcher-editor-heading"] [name="layout_json"]').inputValue());assert.equal(layout.order[0],'tasks');assert.equal(layout.columns,1);
   await page.getByRole('button',{name:'Atur layout bawaan'}).click();layout=JSON.parse(await page.locator('[aria-labelledby="launcher-editor-heading"] [name="layout_json"]').inputValue());assert.equal(layout.order[0],'approvals');assert.equal(layout.columns,2);
   assert.equal(await page.evaluate(()=>window.__launcherSaved),undefined,'Reset never silently saves');
   await page.getByRole('button',{name:'Simpan layout Beranda',exact:true}).click();await page.getByRole('status').waitFor();assert.equal(JSON.parse(await page.evaluate(()=>window.__launcherSaved.layout_json)).columns,2);
   const keys=await page.locator('[data-launcher-widget]').evaluateAll(nodes=>nodes.map(node=>node.dataset.launcherWidget));assert.deepEqual(keys,['notifications','directory','agenda','tasks'],'Only allowed rendered slots, actual DOM order (not visual CSS order)');
   const columns=await page.locator('[data-launcher-columns]').evaluate(node=>getComputedStyle(node).gridTemplateColumns.split(' ').length);assert.equal(columns,width>=1024?2:1);
   const builderList=page.getByRole('list',{name:'Urutan widget Beranda dan widget bebas',exact:true});
   await page.getByRole('heading',{name:'Dashboard Builder — tata letak per domain dan per peran',exact:true}).waitFor();
   assert.ok(await builderList.isVisible(),'Builder widget list renders at '+width);
   assert.ok(await builderList.getByText('Buku Panduan',{exact:true}).isVisible(),'Widget bebas row visible at '+width);
   const turun=builderList.getByRole('button',{name:'Turunkan Tugas',exact:true});
   assert.equal(await turun.isDisabled(),false);
   await turun.click();
   assert.match(await builderList.getByRole('listitem').first().innerText(),/Buku Panduan/,'Builder moves widgets in real DOM order at '+width);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width);
   console.log(width+'px: accessible move/reset/save, fixed preview, real DOM order and filtered grid PASS');
  }
  await page.goto(`http://127.0.0.1:${server.address().port}/studio/dashboard?unavailable`);await page.getByRole('alert').first().waitFor();assert.equal(await page.getByRole('button',{name:'Simpan tata letak',exact:true}).isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Simpan layout Beranda',exact:true}).isDisabled(),true);
  assert.deepEqual(errors,[]);

} finally {if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve));}
