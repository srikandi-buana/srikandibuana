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
const mocks={
 'next/link': "import React from 'react'; export default function Link(props){return React.createElement('a',props);}",
 'next/navigation': "export const useRouter=()=>({refresh(){}});",
 '@/app/actions/member-profile': "export async function updateMemberProfile(){return {ok:true,message:'Profil fixture tersimpan'};}",
 '@/app/actions/account-settings': "export async function changeOwnPassword(){return {ok:false,message:'Batas pengujian keamanan'};}",
 '@/app/actions/member-training': "export async function enrollOwnTrainingSession(){return {ok:false,message:'Fixture'};} export async function cancelOwnTrainingSession(){return {ok:false,message:'Fixture'};} ",
 '@/app/actions/member-onboarding': "export async function inviteMemberPortal(_prev,form){return form.get('delivery')==='manual'?{ok:true,message:'Undangan fixture',path:'/aktivasi-anggota/'+'0'.repeat(64)}:{ok:true,message:'Undangan fixture diterima SMTP'};} export async function resendMemberEmailVerification(){return {ok:true,message:'Verifikasi ulang fixture'};} export async function activateMemberPortal(){return {ok:true,message:'Aktivasi fixture selesai'};}",
 '@/app/actions/forms': "export async function submitJoinInterest(){return {ok:true,name:'Pendaftar',ref:'MGB-FIXTURE',message:'Pengajuan fixture tersimpan'};}",
 '@/app/actions/profile-cv': "export async function saveProfileMedia(){return {ok:false,message:'Fixture unggah'};} export async function saveProfileCv(){return {ok:true,message:'Fixture CV tersimpan'};}",
 '@/app/actions/registration-pathways': "export async function resendCommunityVerification(){return {ok:true,message:'Fixture verifikasi terkirim'};} export async function submitPartnerInterest(){return {ok:true,message:'Fixture minat mitra tersimpan'};}",
 '@/app/actions/editor-media': "export async function listEditorMedia(){return [];}",
 '@/app/actions/komunitas': "export async function buatKabar(){return {ok:true,message:'Fixture'};} export async function ubahKabar(){return {ok:true,message:'Fixture'};} export async function hapusKabar(){return {ok:true,message:'Fixture'};} export async function toggleIkutiKategori(){return {ok:true,message:'Fixture'};} export async function toggleIkutiPengguna(){return;} export async function toggleFavoritProfil(){return;} export async function laporkanAkun(){return {ok:true,message:'Fixture'};} export async function tindakLaporanAkun(){return {ok:true,message:'Fixture'};}",
 '@/components/forum-aksi': "export function ForumSukaForm(){return null;} export function ForumBalasanMenu(){return null;}",
 '@/lib/public-site-settings': "import {DEFAULT_PUBLIC_SITE_SETTINGS} from '@/lib/site-settings-schema'; export async function getPublicSiteSettings(){return DEFAULT_PUBLIC_SITE_SETTINGS;}",
 '@/lib/public-data': "export async function loadPublicData(name,fn,fallback){return {data:await fn(),unavailable:false};}",
 '@/lib/db': "export const rowsFromResult=x=>x; export const getV9Sql=()=>async strings=>strings.join('').includes('SELECT legal_name')?[{legal_name:'Organisasi Uji',short_name:'Srikandi Buana',status:'active',legal_status:'Data uji',address:'Desa Uji'}]:[{field_key:'pertanian',name:'Bidang Pertanian',short_name:'Pertanian',mandate:'Mandat uji dari registry'}];",
 '@/lib/cloudinary-files': "export function siteAssetUrl(p){return p || '';} export const MAX_FILE_BYTES=3145728; export function isAllowedFile(){return false;} export async function verifyFileSignature(){return null;} export function sha256Hex(){return '';} export async function uploadCloudinaryAsset(){throw Error('Fixture');} export function deleteCloudinaryAsset(){}",
};
const bundle=await build({stdin:{resolveDir:root,loader:'tsx',contents:`
 import React from 'react'; import {createRoot} from 'react-dom/client';
 import {ProfilClient} from './src/app/app/(area)/anggota/profil/profil-client';
 import {ProfilEditor} from './src/components/profil-editor';
 import {AnggotaHomeClient} from './src/app/app/(area)/anggota/dashboard-client';
 import {JoinForm} from './src/components/join-form';
 import {MemberActivationForm,MemberPortalInvitePanel} from './src/components/member-onboarding-forms';
 import PublicProfile from './src/app/(public)/profil/page';
 const profile={personId:'test',legalName:'Anggota Pengujian',preferredName:'Anggota Uji',email:'alamat-sangat-panjang-untuk-uji-responsive@example.test',phone:'08123456789',village:'Desa Uji',address:'',district:'',regency:'',province:'',postalCode:'',memberNumber:'SB-TEST-001',membershipStatus:'active',joinedOn:'2026-11-29',role:'Anggota',scope:'Data pribadi',interests:[],lastLoginAt:null};
 const data={profile:{...profile,membershipId:'test'},attendance:null,events:[],trainings:[],tasks:[],errors:[]};
 (async()=>{const mode=new URLSearchParams(location.search).get('mode');
 const view=mode==='public'?await PublicProfile():mode==='portal'?<AnggotaHomeClient data={data} role="Anggota"/>:mode==='join'?<JoinForm/>:mode==='activate'?<MemberActivationForm token={'0'.repeat(64)}/>:mode==='invite'?<MemberPortalInvitePanel membershipId="10000000-0000-4000-8000-000000000001" email="anggota@example.test" emailVerified={true}/>:<div><ProfilClient profile={profile} loadError={false}/><div className="mt-8"><ProfilEditor profile={profile}/></div></div>;
 createRoot(document.getElementById('root')).render(<main className="mx-auto max-w-6xl p-4">{view}</main>);})();
`},bundle:true,write:false,jsx:'automatic',platform:'browser',alias:{'@':root+'/src'},define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'boundaries',setup(plugin){plugin.onResolve({filter:/^(next\/link|next\/navigation|@\/app\/actions\/(member-profile|account-settings|member-training|member-onboarding|forms|profile-cv|registration-pathways|editor-media|komunitas|forum)|@\/lib\/(public-site-settings|public-data|db|cloudinary-files)|@\/components\/forum-aksi)$/},args=>({path:args.path,namespace:'mock'}));plugin.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:mocks[args.path],loader:'jsx',resolveDir:root}));}}]});
const css=readdirSync(root+'/.next/static/chunks').filter(file=>file.endsWith('.css')).map(file=>readFileSync(root+'/.next/static/chunks/'+file,'utf8')).join('\n');
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text.replaceAll('</script>','<\\/script>')}</script></body></html>`;
const server=createServer((request,response)=>{response.setHeader('Content-Type','text/html');response.end(html);});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 for(const width of [320,390,768,1200]){
  await page.setViewportSize({width,height:900});
  for(const mode of ['profile','portal','public','join','activate','invite']){
   await page.goto(`http://127.0.0.1:${server.address().port}/?mode=${mode}`);await page.locator('#root main > *').first().waitFor();
   if(mode==='profile'){
    await page.getByRole('heading',{name:'Anggota Uji',exact:true}).waitFor();
    await page.getByLabel('Nama tampilan',{exact:false}).fill('Nama tampilan diperbarui');
    await page.getByRole('button',{name:'Simpan profil',exact:true}).click();await page.getByRole('status').filter({hasText:'Profil fixture tersimpan'}).waitFor();
    assert.equal(await page.getByLabel('Status keanggotaan',{exact:false}).isDisabled(),true);
   }else if(mode==='portal'){
    assert.equal(await page.getByRole('link',{name:'Kontribusi saya',exact:false}).count(),1);
   }else if(mode==='public'){
    await page.getByRole('heading',{name:'Srikandi Buana',exact:true}).waitFor();
    assert.equal(await page.getByRole('link',{name:'Tumbuh bersama kami',exact:false}).getAttribute('href'),'/gabung');
   }else if(mode==='join'){
    await page.getByLabel('Nama lengkap',{exact:false}).fill('Pendaftar Uji');await page.getByLabel('Nomor WhatsApp',{exact:false}).fill('08123456789');await page.getByLabel('Email',{exact:false}).fill('pendaftar@example.test');await page.getByLabel('Provinsi',{exact:false}).fill('Jawa Tengah');await page.getByLabel('Kabupaten / Kota',{exact:false}).fill('Kabupaten Magelang');await page.getByLabel('Kecamatan',{exact:false}).fill('Kedu');await page.getByLabel('Desa / Kelurahan',{exact:false}).fill('Ngadimulyo');await page.getByLabel(/Detail alamat/).fill('Jl. Raya No. 1 RT 01');await page.locator('input[name="setuju"]').check();
    await page.getByRole('button',{name:'Kirim minat bergabung'}).click();await page.getByText('MGB-FIXTURE',{exact:true}).waitFor();
   }else if(mode==='activate'){
    await page.getByLabel('Kata sandi baru',{exact:true}).fill('Kata-Sandi-Uji-2026');await page.getByLabel('Ulangi kata sandi',{exact:true}).fill('Kata-Sandi-Uji-2026');await page.getByRole('button',{name:'Aktifkan akun portal'}).click();await page.getByRole('link',{name:'Masuk ke akun saya'}).waitFor();
   }else if(mode==='invite'){
    await page.getByRole('button',{name:'Kirim email aktivasi 48 jam'}).click();await page.getByRole('status').filter({hasText:'Undangan fixture diterima SMTP'}).waitFor();assert.equal(await page.getByLabel('Link aktivasi',{exact:true}).count(),0);
   }
   const inputs=await page.locator('.sb-input').evaluateAll(nodes=>nodes.filter(node=>node.getBoundingClientRect().width>0).map(node=>({radius:parseFloat(getComputedStyle(node).borderTopLeftRadius),height:node.getBoundingClientRect().height})));
   for(const input of inputs) assert.ok(input.radius>=6 && input.radius<=12 && input.radius<input.height/2,`${mode}: oval input at ${width}: ${JSON.stringify(input)}`);
   if(inputs.length) {
    for(const radius of ['6px','10px','12px']) {
     await page.evaluate(value=>document.documentElement.style.setProperty('--sb-radius-sm',value),radius);
     assert.ok((await page.locator('.sb-input').evaluateAll(nodes=>nodes.filter(node=>node.getBoundingClientRect().width>0).map(node=>getComputedStyle(node).borderTopLeftRadius))).every(value=>value===radius),`${mode}: shared input token not respected`);
    }
    await page.evaluate(()=>document.documentElement.style.removeProperty('--sb-radius-sm'));
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${mode} overflow at ${width}`);
  }
  console.log(`${width}px: private/public profile, portal destinations, join receipt, activation and staff invitation PASS`);
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
