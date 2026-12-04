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
const mock = {
  'next/link': `import React from 'react'; export default function Link({children, ...props}) { return React.createElement('a', props, children); }`,
  'next/navigation': `export const usePathname = () => '/app/cepat';`,
  '@/app/actions/auth': `export async function logout() {} export async function switchIdentityContext() {}`,
  '@/components/search-dialog': `import React from 'react'; export function SearchProvider({children}) { return children; } export function SearchButton() { return React.createElement('button', {'aria-label':'Cari',className:'inline-flex h-9 w-9 shrink-0 items-center justify-center'}, '⌕'); }`,
};
const bundle = await build({
  stdin: { contents: `import React from 'react'; import {createRoot} from 'react-dom/client';
    import {AppShell} from './src/components/app-shell';
    import {ServiceActionDirectory} from './src/components/service-action-directory';
    import {getServiceActions} from './src/lib/service-actions';
    const identity={userId:'test',organizationId:'org',memberId:'test',name:'Pengurus Pengujian',role:'Administrator Organisasi',roleKey:'organization_admin',scope:'Organisasi',home:'/app',permissions:['*'],note:''};
    createRoot(document.getElementById('root')).render(<AppShell identity={identity} accounts={[]} activeApp="launcher" nav={[]} notices={[]}><ServiceActionDirectory actions={getServiceActions(identity,['organisasi','pertanian','pelatihan','usaha'])}/></AppShell>);`,
    resolveDir: root, loader: 'tsx',
  }, bundle: true, write: false, jsx: 'automatic', platform: 'browser',
  alias: {'@': root + '/src'}, define: {'process.env.NODE_ENV': '"production"'},
  plugins: [{name:'test-framework-boundaries',setup(plugin) {
    plugin.onResolve({filter: /^(next\/link|next\/navigation|@\/app\/actions\/auth|@\/components\/search-dialog)$/}, args => ({path:args.path,namespace:'mock'}));
    plugin.onLoad({filter:/.*/,namespace:'mock'}, args => ({contents:mock[args.path],loader:'jsx',resolveDir:root}));
  }}],
});
const css = readdirSync(root+'/.next/static/chunks').filter(file=>file.endsWith('.css')).map(file=>readFileSync(root+'/.next/static/chunks/'+file,'utf8')).join('\n');
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text.replaceAll('</script>','<\\/script>')}</script></body></html>`;
const server=createServer((request,response)=>{ response.setHeader('Content-Type','text/html');response.end(html); });
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await playwright.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  for(const width of [320,360,390,640,768,1024,1440]) {
    await page.setViewportSize({width,height:900});
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const link=page.getByRole('link',{name:'Tambah dan kelola data layanan',exact:true});
    await link.waitFor({state:'visible'});
    const rect=await link.boundingBox();
    assert.ok(rect.x>=0 && rect.x+rect.width<=width,`Create link clipped at ${width}: ${JSON.stringify(rect)}`);
    const controls=await page.locator('header button, header a').evaluateAll(nodes=>nodes.map(node=>({label:node.getAttribute('aria-label'),rect:node.getBoundingClientRect().toJSON()})).filter(item=>item.rect.width>0&&item.rect.height>0));
    for(let i=0;i<controls.length;i++) for(let j=i+1;j<controls.length;j++) {
      const a=controls[i].rect,b=controls[j].rect;
      assert.ok(!(Math.min(a.right,b.right)>Math.max(a.left,b.left)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1),`Overlapping topbar controls at ${width}`);
    }
    await link.click();
    await page.waitForURL('**/app/cepat');
    await page.getByLabel('Cari layanan',{exact:true}).fill('jurnal');
    assert.equal(await page.getByRole('heading',{name:'Jurnal',exact:true}).count(),1);
    await page.getByLabel('Jenis akses').selectOption('create');
    assert.equal(await page.getByRole('link',{name:'Tambah Jurnal',exact:true}).count(),1);
    assert.ok(await page.getByRole('link',{name:'Tambah Jurnal',exact:true}).getAttribute('href')==='/app/keuangan/jurnal#journal-date');
    console.log(`${width}px: PASS (visible, no header overlap, click, search/filter/create destination)`);
  }
  assert.deepEqual(errors,[]);
} finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
