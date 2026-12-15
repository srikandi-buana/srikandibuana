import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const moduleUrl = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString('base64');
const identityUrl = moduleUrl(read('../src/lib/identity.ts'));
const { getServiceActions } = await import(moduleUrl(read('../src/lib/service-actions.ts').replace('"./identity"', JSON.stringify(identityUrl))));
const fields = ['organisasi', 'pertanian', 'pelatihan', 'usaha'];
const identity = (permissions, roleKey = 'field_staff', field) => ({
  userId: 'test', organizationId: 'org', memberId: 'member', name: 'Test', role: roleKey,
  roleKey, scope: 'test', home: '/app', permissions, field, note: '',
});
const admin = getServiceActions(identity(['*'], 'organization_admin'), fields);
assert.ok(admin.length >= 40, `Expected cross-service coverage, got ${admin.length}`);
assert.equal(new Set(admin.map(item => item.key)).size, admin.length);
for (const key of ['journals', 'budget', 'periods', 'letters', 'meetings', 'catalog', 'inventory', 'orders', 'training', 'agriculture', 'files', 'theme']) {
  assert.ok(admin.some(item => item.key === key), `Missing service ${key}`);
}
const finance = getServiceActions(identity(['finance:*', 'files:read'], 'treasurer'), fields);
assert.ok(finance.some(item => item.key === 'journals' && item.create));
assert.ok(!finance.some(item => item.group.startsWith('Bidang') || item.group === 'Studio'));
const secretary = getServiceActions(identity(['secretariat:*', 'finance:read', 'organization:read'], 'secretary'), fields);
assert.ok(secretary.some(item => item.key === 'letters' && item.create));
assert.ok(secretary.some(item => item.key === 'journals' && !item.create && !item.manage));
assert.ok(!secretary.some(item => item.key === 'theme'));
const member = getServiceActions(identity(['member:self', 'files:read', 'files:upload'], 'member'), fields);
assert.ok(member.some(item => item.key === 'profile' && item.manage && !item.create));
assert.ok(!member.some(item => item.group === 'Keuangan' || item.group.startsWith('Bidang')));
const cashier = getServiceActions(identity(['pos:sell', 'files:read'], 'cashier'), ['usaha']);
assert.ok(cashier.some(item => item.key === 'pos' && item.create));
assert.ok(!cashier.some(item => item.key === 'catalog'));
const staff = getServiceActions(identity(['field:pertanian:read', 'field:pertanian:activity:write']), fields);
assert.ok(staff.some(item => item.key === 'pertanian-activities' && item.create));
assert.ok(staff.every(item => item.group === 'Bidang pertanian'));
assert.ok(!staff.find(item => item.key === 'pertanian-programs').create);
assert.ok(!getServiceActions(identity(['*'], 'organization_admin'), []).some(item => item.group.startsWith('Bidang') || item.key === 'pos'));
assert.deepEqual(getServiceActions(identity(['portal:read'], 'partner_viewer'), fields), []);
const readOnly = getServiceActions(identity(['field:pelatihan:read', 'field:pelatihan:data:write']), ['pelatihan']);
assert.ok(!readOnly.find(item => item.key === 'training').create, 'Both manage and data write are required');
const docsRead = getServiceActions(identity(['secretariat:read']), fields);
assert.ok(!docsRead.some(item => item.key === 'templates'), 'Template page needs documents:write');

// Every destination must resolve to a real App Router page, including dynamic field sections.
const root = new URL('../src/app/', import.meta.url);
const routes = readdirSync(root, { recursive: true }).filter(path => path.endsWith('page.tsx')).map(path => {
  const route = '/' + path.split('/').filter(segment => !segment.startsWith('(') && segment !== 'page.tsx').join('/');
  return new RegExp('^' + route.replace(/\[[^\]]+\]/g, '[^/]+') + '$');
});
for (const action of admin) {
  assert.ok(routes.some(route => route.test(action.href)), `Unresolved route ${action.href}`);
  assert.ok(!/refund|rekonsiliasi|invoice|workflow|portal/.test(action.href), `Unimplemented capability offered: ${action.href}`);
}
const componentSources = readdirSync(new URL('../src/components/', import.meta.url)).filter(path => path.endsWith('.tsx')).map(path => read('../src/components/' + path)).join('\n');
for (const action of admin.filter(action => action.createHref)) {
  const url = new URL(action.createHref, 'https://workspace.test');
  assert.ok(routes.some(route => route.test(url.pathname)), `Unresolved create destination ${action.createHref}`);
  if (url.hash) assert.ok(componentSources.includes(`id="${url.hash.slice(1)}"`) || read('../src/app/app/(area)/sekretariat/rapat/page.tsx').includes(`id="${url.hash.slice(1)}"`) || read('../src/app/app/(area)/sekretariat/dokumen/page.tsx').includes(`id="${url.hash.slice(1)}"`) || read('../src/app/app/(area)/keuangan/kas-bank/page.tsx').includes(`id="${url.hash.slice(1)}"`), `Missing form anchor ${url.hash}`);
}
const shell = read('../src/components/app-shell.tsx');
const button = shell.match(/<Link href="\/app\/cepat"[^>]*>/)?.[0];
assert.ok(button);
assert.match(button, /aria-label="Tambah dan kelola data layanan"/);
const className = button.match(/className="([^"]+)"/)?.[1];
assert.ok(className.split(' ').includes('inline-flex'));
assert.ok(!className.split(' ').some(token => token === 'hidden' || token.endsWith(':hidden')), 'Create link must remain visible at all breakpoints');
assert.match(button, /min-w-9/);
const page = read('../src/app/app/(launcher)/cepat/page.tsx');
assert.match(page, /ServiceActionDirectory actions=\{serviceActions\}/);
assert.match(page, /registryRows.filter\(row => row.is_enabled\)/);
assert.match(page, /Layanan bidang nonaktif/);
assert.match(page, /canSellPos/);
console.log(`Service actions: PASS (${admin.length} destinations; role/permission, disabled registry, route coverage, responsive link contract)`);
