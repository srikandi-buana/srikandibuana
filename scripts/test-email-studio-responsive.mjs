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

mkdirSync(root+'/.cache/email-preview',{recursive:true});
const bundle=await build({stdin:{resolveDir:root,loader:'tsx',contents:`
 import React from 'react';import {createRoot} from 'react-dom/client';
 import {EmailControlsEditor,EmailTestForm,EmailRetryForm} from './src/components/studio/email-controls';
 import {DEFAULT_ACTIVITY_EMAIL_SETTINGS} from './src/lib/activity-email-settings';
 createRoot(document.getElementById('root')).render(<main className="mx-auto max-w-7xl space-y-5 p-4"><EmailControlsEditor settings={DEFAULT_ACTIVITY_EMAIL_SETTINGS} revision={0} origin="https://portal.example.test"/><EmailTestForm/><EmailRetryForm id="10000000-0000-4000-8000-000000000001"/></main>);
 `},bundle:true,write:false,jsx:'automatic',platform:'browser',alias:{'@':root+'/src'},define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'mock-actions',setup(plugin){plugin.onResolve({filter:/^@\/app\/actions\/email-controls$/},args=>({path:args.path,namespace:'mock'}));plugin.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:"export async function saveEmailControls(){return {ok:true,message:'Pengaturan fixture tersimpan'}};export async function sendEmailTest(){return {ok:true,message:'Uji fixture diterima SMTP'}};export async function retryFailedEmail(){return {ok:true,message:'Retry fixture dijadwalkan'}};",loader:'js'}));}}]});
const css=readdirSync(root+'/.next/static/chunks').filter(file=>file.endsWith('.css')).map(file=>readFileSync(root+'/.next/static/chunks/'+file,'utf8')).join('\n');
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text.replaceAll('</script>','<\\/script>')}</script></body></html>`;
const server=createServer((request,response)=>{response.setHeader('Content-Type','text/html');response.end(html);});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 for(const width of [320,390,768,1200]){
  await page.setViewportSize({width,height:900});await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.getByRole('heading',{name:'Kebijakan organisasi'}).waitFor();
  await page.getByLabel('Nama pengirim',{exact:true}).fill('Nama Organisasi Uji');
  await page.getByLabel('Jenis contoh').selectOption('agenda');
  const frame=page.frameLocator('iframe');await frame.getByRole('heading',{name:'Undangan agenda untuk Anda'}).waitFor();
  assert.equal(await frame.getByText('Nama Organisasi Uji',{exact:true}).count(),1);
  await page.getByRole('button',{name:'Simpan pengaturan',exact:true}).click();await page.getByRole('status').filter({hasText:'Pengaturan fixture tersimpan'}).waitFor();
  await page.getByRole('button',{name:'Kirim email uji ke akun saya',exact:true}).click();await page.getByRole('status').filter({hasText:'Uji fixture diterima SMTP'}).waitFor();
  await page.getByLabel('Alasan percobaan ulang').fill('Konfigurasi sudah diperbaiki');await page.getByLabel('Saya sudah memeriksa penyebab', {exact:false}).check();
  await page.getByRole('button',{name:'Coba ulang kiriman gagal',exact:true}).click();await page.getByRole('status').filter({hasText:'Retry fixture dijadwalkan'}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow '+width);
  if(width===390)await page.screenshot({path:root+'/.cache/email-preview/studio-mobile.png',fullPage:true});
  console.log(`${width}px: email settings, live preview, save, test, retry PASS (mocked actions)`);
 }
 assert.deepEqual(errors,[]);
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
