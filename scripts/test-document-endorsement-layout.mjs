// Optional Chromium harness; install dependencies as for test:workspace-responsive.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { readFileSync, readdirSync, mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
const fixtureUrl='https://srikandibuana.vercel.app/verifikasi-surat/'+'0'.repeat(64);
const fixtureQr=await QRCode.toDataURL(fixtureUrl,{width:240,margin:4,errorCorrectionLevel:'M'});
const deps = createRequire(new URL('../.cache/responsive-test/package.json', import.meta.url));
const { build } = deps('esbuild');
const { chromium: playwright } = deps('playwright-core');
const modulePath = deps.resolve('@sparticuz/chromium');
const { default: chromium } = await import(pathToFileURL(modulePath).href);
const root = process.cwd();
if (process.platform === 'linux') {
  const libraries = join(root, '.cache/responsive-test/al2023');
  if (!existsSync(join(libraries, 'lib/libnspr4.so'))) {
    mkdirSync(libraries, {recursive:true});
    const tar = join(root, '.cache/responsive-test/al2023.tar');
    writeFileSync(tar, brotliDecompressSync(readFileSync(join(dirname(modulePath),'../bin/al2023.tar.br'))));
    execFileSync('tar',['-xf',tar,'-C',libraries]);
  }
  process.env.LD_LIBRARY_PATH=join(libraries,'lib')+(process.env.LD_LIBRARY_PATH?':'+process.env.LD_LIBRARY_PATH:'');
}
const result=await build({stdin:{resolveDir:root,loader:'tsx',contents:String.raw`
  import React from 'react'; import {createRoot} from 'react-dom/client';
  import {SecretariatDocumentSheet} from './src/components/secretariat-document-sheet';
  import {SECRETARIAT_TEMPLATES} from './src/lib/secretariat-templates';
  const params=new URLSearchParams(location.search);
  const template=SECRETARIAT_TEMPLATES.find(item=>item.code===params.get('code')) || SECRETARIAT_TEMPLATES[1];
  const examples={penerima:'Pengurus dan anggota — DATA UJI',tujuan:'Instansi tujuan — DATA UJI',perihal:'Undangan koordinasi program kerja',nama_agenda:'Rapat Koordinasi Program Kerja',hari_tanggal:'2026-12-01',waktu:'09.00–11.00 WIB',tempat:'Sekretariat organisasi — DATA UJI',agenda_pembahasan:'Evaluasi kegiatan sebelumnya\nPembahasan rencana kerja\nPenetapan tindak lanjut',penandatangan:'Nama Penandatangan — DATA UJI',jabatan_penandatangan:'Ketua',catatan:'Dokumen contoh tata letak. Bukan undangan atau keputusan yang berlaku.'};
  const content={version:1,templateCode:template.code,templateName:template.name,documentHeading:template.documentHeading,title:template.code==='TPL-UND'?'Undangan Koordinasi Program Kerja':'Contoh '+template.name+' — DATA UJI',documentNumber:null,documentDate:'2026-11-29',ownerLabel:'Sekretariat',organization:{shortName:params.has('foreign')?'Organisasi Lain':'Srikandi Buana',legalName:params.has('foreign')?'Nama Legal Organisasi Lain':'Kelompok Wanita Tani Srikandi Buana',address:'Desa Ngadimulyo, Kedu, Temanggung — alamat contoh tata letak'},groups:template.sections.map(section=>({title:section.title,fields:section.fields.map(key=>{const field=template.fields.find(item=>item.key===key);return {key,label:field.label,type:field.type,value:params.has('long')&&key==='pelaksanaan'?Array.from({length:200},(_,i)=>'Catatan pelaksanaan terverifikasi baris '+(i+1)).join('\n'):examples[key]||(field.type==='date'?'2026-12-01':'Contoh '+field.label+' — DATA UJI')};})}))};
  createRoot(document.getElementById('root')).render(<div style={{height:'300px',overflow:'hidden'}}><div className="print:hidden">KONTROL WORKSPACE TIDAK BOLEH TERCETAK</div><SecretariatDocumentSheet content={content} number="CONTOH-001/BUKAN-SURAT-RESMI" date="2026-11-29" reference="DOC-CONTOH-BUKAN-DOKUMEN-RESMI" revision={1} draft={false} endorsement={{qr:__QR__,url:__URL__,hash:"0".repeat(64),chain:[{role:"secretary",roleLabel:"Penyusun",stageLabel:"Sah",name:"Akun Uji — SIMULASI TIDAK BERLAKU",signedAt:"2026-11-29T12:00:00Z",id:"SIM-1"},{role:"chair",roleLabel:"Pengesah",stageLabel:"Sah",name:"Akun Uji — SIMULASI TIDAK BERLAKU",signedAt:"2026-11-29T12:30:00Z",id:"SIM-2"}]}}/></div>);
`.replace('__QR__',JSON.stringify(fixtureQr)).replace('__URL__',JSON.stringify(fixtureUrl))},bundle:true,write:false,jsx:'automatic',platform:'browser',alias:{'@':root+'/src'},define:{'process.env.NODE_ENV':'"production"'}});
const css=readdirSync(root+'/.next/static/chunks').filter(file=>file.endsWith('.css')).map(file=>readFileSync(root+'/.next/static/chunks/'+file,'utf8')).join('\n');
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${result.outputFiles[0].text.replaceAll('</script>','<\\/script>')}</script></body></html>`;
const server=createServer((request,response)=>{if(request.url==='/brand/mark.png'||request.url==='/brand/logo-srikandi-buana.png'){response.setHeader('Content-Type','image/png');response.end(readFileSync(root+'/public'+request.url));return;}response.setHeader('Content-Type','text/html');response.end(html);});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
  const page=await browser.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const base='http://127.0.0.1:'+server.address().port;
  for(const code of ['TPL-SK','TPL-UND','TPL-KEL','TPL-NOT','TPL-LAP','TPL-SPR']) {
    for(const width of [320,768,1200]) {
      await page.setViewportSize({width,height:900});await page.goto(base+'/?code='+code);
      await page.locator('.doc-sheet h1').waitFor();
      assert.equal(await page.locator('.doc-sheet h1').innerText(),'SRIKANDI BUANA');
      assert.equal(await page.locator('.doc-draft').count(),0);
      if(code==='TPL-UND'){await page.locator('.doc-logo-full').waitFor();assert.equal(await page.locator('.doc-logo-full').evaluate(img=>img.complete&&img.naturalWidth>0),true,'Official logo must load');assert.equal(await page.getByText('Perempuan tani. Penggerak kemandirian.',{exact:true}).count(),1);}
      const signerNames=await page.locator('.doc-signer').allInnerTexts();assert.ok(signerNames.length>=1&&signerNames.every(t=>t==='Akun Uji — SIMULASI TIDAK BERLAKU'),'penanda tangan tampil: '+JSON.stringify(signerNames));
      const qrImage=await page.getByAltText('QR verifikasi pengesahan surat').screenshot();
      const pixels=PNG.sync.read(qrImage);
      assert.equal(jsQR(new Uint8ClampedArray(pixels.data),pixels.width,pixels.height)?.data,fixtureUrl,code+' QR unreadable at '+width);
      const metrics=await page.locator('.doc-sheet').evaluate(node=>({width:node.getBoundingClientRect().width,scroll:node.scrollWidth,client:node.clientWidth}));
      assert.ok(metrics.width<=width && metrics.scroll<=metrics.client+1,code+' overflows at '+width);
    }
    await page.emulateMedia({media:'print'});
    const clipping=await page.locator('.doc-sheet').evaluate(node=>{let ancestor=node.parentElement;while(ancestor){const s=getComputedStyle(ancestor);if(['hidden','auto','scroll','clip'].includes(s.overflowY))return true;ancestor=ancestor.parentElement;}return false;});
    assert.equal(clipping,false,'Print must not be clipped by shell ancestors');
    const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true});
    assert.ok(pdf.length>5000);
    const pages=(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length;
    if (["TPL-UND", "TPL-KEL", "TPL-SK", "TPL-SPR"].includes(code)) assert.equal(pages,1,code+" short fixture should fit one A4 page");
    if(code === "TPL-UND") await page.locator(".doc-sheet").screenshot({path:".cache/responsive-test/endorsement-preview.png"});
    if(code === "TPL-UND") await page.locator(".doc-letterhead").screenshot({path:".cache/responsive-test/invitation-letterhead.png"});
    console.log(code+": "+pages+" PDF pages");
    await page.emulateMedia({media:'screen'});
    console.log(code+': PASS (320/768/1200px, account signer, scannable QR, no clipping, PDF)');
  }
  await page.goto(base+'/?code=TPL-UND&foreign=1');await page.locator('.doc-sheet h1').waitFor();
  assert.equal(await page.locator('.doc-logo-full').count(),0,'Never apply Srikandi logo to another organization snapshot');
  assert.equal(await page.locator('.doc-sheet h1').innerText(),'ORGANISASI LAIN');
  await page.goto(base+'/?code=TPL-LAP&long=1');await page.locator('.doc-trace').waitFor();
  await page.emulateMedia({media:'print'});
  const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true});
  const pageCount=(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length;
  assert.ok(pageCount>=3,'Long report must produce multiple PDF pages, got '+pageCount);
  assert.deepEqual(errors,[]);
  console.log('Long report PDF: PASS ('+pageCount+' pages). This is explicitly invalid endorsement fixture presentation, not live approval or delivery.');
} finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
