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
   import {WorkspaceDensityEditor} from './src/components/studio/workspace-density-editor';
   import {WorkspaceDensityBoundary} from './src/components/workspace-density-boundary';
   import {normalizeWorkspaceDensity} from './src/lib/workspace-density-schema';
   const settings=normalizeWorkspaceDensity({apps:{keuangan:'comfortable',sekretariat:'compact'}});
   createRoot(document.getElementById('root')).render(<WorkspaceDensityBoundary settings={settings} available={true}><main className="mx-auto max-w-6xl p-4"><WorkspaceDensityEditor initialSettings={settings} available={!location.search.includes('unavailable')}/></main></WorkspaceDensityBoundary>);`,resolveDir:root,loader:'tsx'},
  bundle:true,write:false,jsx:'automatic',platform:'browser',alias:{'@':root+'/src'},define:{'process.env.NODE_ENV':'"production"'},
  plugins:[{name:'density-boundaries',setup(plugin){
   plugin.onResolve({filter:/^(next\/navigation|@\/app\/actions\/workspace-density)$/},args=>({path:args.path,namespace:'mock'}));
   plugin.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:args.path==='next/navigation'?`const router={refresh(){}};export const useRouter=()=>router;export const usePathname=()=>location.pathname;`:`export async function saveWorkspaceDensity(previous,form){window.__densitySaved=Object.fromEntries(form);return {ok:true,message:'Kepadatan tampilan tersimpan untuk organisasi ini.',revision:Number(form.get('revision'))+1};}`,loader:'js'}));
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
  for(const width of [320,390,768,1200]) {
    await page.setViewportSize({width,height:1000});
    await page.goto(`http://127.0.0.1:${server.address().port}/studio/tema`);
    const preview=page.getByLabel('Pratinjau lokal');
    const sizes={};
    for(const value of ['standard','compact','comfortable']){
      await preview.selectOption(value);
      const box=page.locator('[data-workspace-density="'+value+'"]').last();
      sizes[value]=await box.locator('td').first().evaluate(td=>parseFloat(getComputedStyle(td).paddingTop));
      const height=await box.getByRole('button',{name:'Contoh tombol'}).evaluate(button=>button.getBoundingClientRect().height);
      if(width<768)assert.ok(height>=44,'Mobile control target >=44px');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No viewport overflow at '+width);
    }
    assert.ok(sizes.compact<sizes.standard && sizes.standard<sizes.comfortable);
    await page.getByLabel('Keuangan',{exact:true}).selectOption('compact');
    await page.getByRole('button',{name:'Simpan kepadatan',exact:true}).click();
    await page.getByRole('status').waitFor();
    assert.equal(await page.evaluate(()=>window.__densitySaved.density_keuangan),'compact');
    await page.getByRole('button',{name:'Atur semua ke standar'}).click();
    assert.equal(await page.getByLabel('Keuangan',{exact:true}).inputValue(),'standard');
    assert.equal(await page.evaluate(()=>window.__densitySaved.density_keuangan),'compact','Reset must not silently persist');
    await page.getByRole('button',{name:'Simpan kepadatan',exact:true}).click();
    await page.waitForFunction(()=>window.__densitySaved.revision==='1');
    assert.equal(await page.evaluate(()=>window.__densitySaved.density_keuangan),'standard');
    // Print must ignore screen density and retain the same table padding.
    await page.emulateMedia({media:'print'});
    const print=[];
    for(const value of ['standard','compact','comfortable']){
      await preview.selectOption(value,{force:true});
      print.push(await page.locator('[data-workspace-density="'+value+'"]').last().locator('td').first().evaluate(td=>getComputedStyle(td).paddingTop));
    }
    assert.equal(new Set(print).size,1,'Print table metrics unchanged');
    await page.emulateMedia({media:'screen'});
    console.log(width+'px: density preview, touch targets, save/reset, revision and print isolation PASS');
  }
  for(const [path,value] of [['/app/keuangan/jurnal','comfortable'],['/app/sekretariat/surat','compact'],['/app/anggota','standard'],['/studio/tema','standard']]){
    await page.goto(`http://127.0.0.1:${server.address().port}${path}`);
    await page.getByRole('heading',{name:'Kepadatan tampilan per aplikasi'}).waitFor();
    assert.equal(await page.locator('[data-workspace-density]').first().getAttribute('data-workspace-density'),value);
  }
  await page.goto(`http://127.0.0.1:${server.address().port}/studio/tema?unavailable`);
  await page.getByRole('alert').waitFor();
  assert.equal(await page.getByRole('button',{name:'Simpan kepadatan',exact:true}).isDisabled(),true);
  assert.deepEqual(errors,[]);

} finally {if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve));}
