import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';
const read = path => readFileSync(new URL(path, import.meta.url),'utf8');
const compiled = ts.transpileModule(read('../src/lib/secretariat-letter-input.ts'), {compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
const { isLetterDate, parseLetterCorrection } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
for (const value of ['2026-02-29','2026-04-31','1899-12-31','invalid','2026-1-01']) assert.equal(isLetterDate(value),false,value);
for (const value of ['2024-02-29','2026-11-29']) assert.equal(isLetterDate(value),true,value);
const org = '10000000-0000-4000-8000-000000000001';
const other = '10000000-0000-4000-8000-000000000002';
const actor = '20000000-0000-4000-8000-000000000001';
const db = new PGlite();
function query(path, context, fn) {
  let source = read(path); if (fn) source = source.slice(source.indexOf(`export async function ${fn}(`));
  const match = source.match(/await sql`([\s\S]*?)`/); assert.ok(match);
  const params=[]; const text=match[1].replace(/\$\{([^}]+)\}/g,(_,key)=>{assert.ok(Object.hasOwn(context,key),key);params.push(context[key]);return `$${params.length}`;});
  return db.query(text,params);
}
const base={'identity.organizationId':org,'identity.userId':actor};
const register = overrides => query('../src/app/actions/secretariat-letters.ts', {...base,direction:'keluar',subject:'Surat pengantar',counterpart:'Dinas Pertanian',number:'001/SB/2026',assignee:'Sekretaris',letterDate:'2026-10-15',...overrides},'registerSecretariatLetter');
try {
  await db.exec(`CREATE SCHEMA v9;
    CREATE TABLE v9.organizations(id uuid PRIMARY KEY,timezone text,status text);
    CREATE TABLE v9.user_accounts(id uuid PRIMARY KEY);
    CREATE TABLE v9.schema_migrations(name text PRIMARY KEY,checksum text);
    CREATE TABLE v9.audit_events(id bigint GENERATED ALWAYS AS IDENTITY, organization_id uuid,actor_user_id uuid,action text,entity_type text,entity_id text,before_state jsonb,after_state jsonb);`);
  await db.query("INSERT INTO v9.organizations VALUES ($1,'Asia/Jakarta','active'),($2,'Asia/Jakarta','active')",[org,other]);
  await db.query('INSERT INTO v9.user_accounts VALUES ($1)',[actor]);
  await db.exec(read('../db/migrations/0005_secretariat_letters.sql'));
  assert.equal((await register()).rows.length,1);
  assert.equal((await db.query('SELECT letter_date::text FROM v9.secretariat_letters')).rows[0].letter_date,'2026-10-15');
  await register({number:'002/SB/2026',letterDate:''});
  const today = (await db.query("SELECT (now() AT TIME ZONE 'Asia/Jakarta')::date::text AS today")).rows[0].today;
  assert.equal((await db.query("SELECT letter_date::text FROM v9.secretariat_letters WHERE number='002/SB/2026'")).rows[0].letter_date,today);
  const current = (await db.query("SELECT id::text,updated_at::text AS version FROM v9.secretariat_letters WHERE number='001/SB/2026'")).rows[0];
  const values={...base,...current,subject:'Surat pengantar dikoreksi',counterpart:'Dinas Kabupaten',number:'003/SB/2026',assignee:'Sekretaris Pengganti',date:'2026-10-14',reason:'Koreksi sesuai surat asli'};
  const form=new FormData(); for(const [k,v] of Object.entries({...values,letter_date:values.date})) form.set(k,v);
  assert.equal(parseLetterCorrection(form).number,'003/SB/2026');
  for(const [key,value] of [['id','invalid'],['version','invalid'],['subject','x'],['reason','short'],['letter_date','2026-02-30'],['number','a\nb']]) {
    const bad = new FormData(); for(const [k,v] of form) bad.set(k,v);bad.set(key,value);assert.equal(parseLetterCorrection(bad),null,key);
  }
  const correct = overrides => query('../src/app/actions/secretariat-letter-corrections.ts',{...values,...overrides});
  assert.equal((await correct({'identity.organizationId':other})).rows.length,0,'Foreign tenant blocked');
  assert.equal((await correct({version:'2000-01-01T00:00:00Z'})).rows.length,0,'Stale version blocked');
  await assert.rejects(correct({number:'002/SB/2026'}),/unique/i);
  assert.equal((await correct()).rows.length,1);
  assert.equal((await correct()).rows.length,0,'Duplicate submission blocked');
  const fresh = (await db.query('SELECT updated_at::text AS version FROM v9.secretariat_letters WHERE id=$1',[current.id])).rows[0].version;
  assert.equal((await correct({version:fresh})).rows.length,0,'No-op blocked');
  await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_correction CHECK(action <> 'secretariat_letter.corrected') NOT VALID");
  await assert.rejects(correct({version:fresh,subject:'Harus rollback'}),/reject_correction/);
  assert.equal((await db.query('SELECT subject FROM v9.secretariat_letters WHERE id=$1',[current.id])).rows[0].subject,values.subject);
  await db.exec('ALTER TABLE v9.audit_events DROP CONSTRAINT reject_correction');
  const audit=(await db.query("SELECT * FROM v9.audit_events WHERE action='secretariat_letter.corrected'")).rows[0];
  assert.equal(audit.before_state.number,'001/SB/2026');assert.equal(audit.after_state.number,'003/SB/2026');assert.equal(audit.after_state.reason,values.reason);
  const transition=next=>query('../src/app/actions/secretariat-letters.ts',{...base,id:current.id,next},'advanceSecretariatLetter');
  assert.equal((await transition('selesai')).rows.length,0,'Cannot skip processing');
  assert.equal((await transition('diproses')).rows.length,1);
  assert.equal((await transition('selesai')).rows.length,1);
  const finished=(await db.query('SELECT updated_at::text AS version, completed_at FROM v9.secretariat_letters WHERE id=$1',[current.id])).rows[0];assert.ok(finished.completed_at);
  assert.equal((await correct({version:finished.version,subject:'Dilarang mengubah surat selesai'})).rows.length,0);
  assert.ok(read('../src/app/actions/secretariat-letter-corrections.ts').includes("requireIdentity('secretariat:letters:write')"));
  console.log('Secretariat letters: dates, validation, actual migration + SQL, tenant/version/no-op guards, duplicate numbers, lifecycle, correction audit and atomic rollback PASS');
} finally {await db.close();}
