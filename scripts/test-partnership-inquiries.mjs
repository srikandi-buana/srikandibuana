import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");

function extractQuery(source, functionName, queryIndex, context) {
  const marker = `export async function ${functionName}(`;
  const offset = source.indexOf(marker);
  assert.ok(offset >= 0, `Function ${functionName} exists`);
  const matches = [...source.slice(offset).matchAll(/await sql`([\s\S]*?)`/g)];
  assert.ok(matches[queryIndex], `${functionName} query ${queryIndex} exists`);
  // Remove the advisory lock before assigning placeholders so its now-unused
  // key parameter is not sent to PostgreSQL/PGlite.
  const querySource = matches[queryIndex][1].replace(
    /SELECT pg_advisory_xact_lock\([\s\S]*?\) AS acquired/,
    "SELECT true AS acquired",
  );
  const params = [];
  const text = querySource.replace(/\$\{([^}]+)\}/g, (_match, key) => {
    assert.ok(Object.hasOwn(context, key), `Interpolation context includes ${key}`);
    params.push(context[key]);
    return "$" + params.length;
  });
  return { text, params };
}

const db = new PGlite();
try {
  await db.exec("CREATE ROLE v9_app");
  await db.exec(read("db/migrations/0001_v9_identity_and_membership.sql"));
  await db.exec(read("db/migrations/0009_field_applications_operational_core.sql"));
  await db.exec(read("db/migrations/0014_business_partnerships_crm.sql"));
  await db.exec(read("db/migrations/0063_institutional_partnership_intake.sql"));

  const organization = (await db.query(
    "SELECT id FROM v9.organizations WHERE slug='srikandi-buana' LIMIT 1",
  )).rows[0];
  assert.ok(organization?.id, "Srikandi Buana organization seeded");

  const actorId = (await db.query(
    "INSERT INTO v9.user_accounts(email,password_hash,status,must_change_password) VALUES('secretariat@example.test','fixture-hash','active',false) RETURNING id",
  )).rows[0].id;

  const actionSource = read("src/app/actions/partnership-inquiries.ts");
  const base = {
    institutionName: "Dinas Contoh Provinsi",
    institutionType: "government",
    governmentLevel: "province",
    country: "Indonesia",
    coverageScope: "province",
    coverageDescription: "Provinsi Contoh dan beberapa kabupaten di wilayah kerja dinas.",
    contactName: "Perwakilan Resmi",
    contactRole: "Kepala Bidang Program",
    email: "kerja.sama@dinas.example.test",
    phone: "+62 812 3456 7890",
    website: "https://dinas.example.test",
    cooperationArea: "market_access",
    cooperationTitle: "Penguatan akses pasar produk pertanian",
    cooperationSummary: "Penjajakan penguatan akses pasar dan rantai pasok bagi kelompok tani perempuan di wilayah program.",
    contributionOffer: "Koordinasi lintas dinas dan fasilitasi jaringan pembeli.",
    requestedSupport: "Pendampingan pemetaan kapasitas produksi dan mutu.",
    expectedBeneficiaries: "Kelompok tani perempuan di wilayah provinsi.",
    assignedUnit: "usaha",
    rateKey: "dinas contoh provinsi:kerja.sama@dinas.example.test",
    CONSENT_VERSION: "test-consent-v1",
    verificationHash: "a".repeat(64),
  };

  const submissionQuery = extractQuery(actionSource, "submitPartnershipInquiry", 0, base);
  const inserted = await db.query(submissionQuery.text, submissionQuery.params);
  assert.equal(inserted.rows.length, 1);
  assert.equal(inserted.rows[0].rate_limited, false);
  const referenceNo = inserted.rows[0].reference_no;
  assert.match(referenceNo, /^KMI-\d{4}-\d{6}$/);

  const inquiry = (await db.query(
    "SELECT * FROM v9.partnership_inquiries WHERE reference_no=$1",
    [referenceNo],
  )).rows[0];
  assert.equal(inquiry.status, "submitted");
  assert.equal(inquiry.assigned_unit, "usaha");
  assert.equal(inquiry.due_diligence_verified_at, null);
  assert.equal(inquiry.business_partner_id, null);
  assert.equal(inquiry.consent_version, "test-consent-v1");
  assert.equal(inquiry.email_verified_at, null);
  assert.equal(inquiry.email_token_hash, base.verificationHash);
  assert.ok(inquiry.email_token_expires_at, "Initial submission stores an expiring verification token hash");

  const verificationQuery = extractQuery(actionSource, "verifyPartnershipInquiryEmail", 0, {
    tokenHash: inquiry.email_token_hash,
  });
  const verifiedOnce = await db.query(verificationQuery.text, verificationQuery.params);
  assert.equal(verifiedOnce.rows.length, 1, "A valid email token is consumed exactly once");
  const verifiedTwice = await db.query(verificationQuery.text, verificationQuery.params);
  assert.equal(verifiedTwice.rows.length, 0, "A consumed email token cannot be reused");
  const emailState = (await db.query(
    "SELECT email_verified_at,email_token_hash,email_token_expires_at FROM v9.partnership_inquiries WHERE id=$1",
    [inquiry.id],
  )).rows[0];
  assert.ok(emailState.email_verified_at, "Email verification timestamp is persisted");
  assert.equal(emailState.email_token_hash, null, "Token hash is erased after use");
  assert.equal(emailState.email_token_expires_at, null, "Token expiry is erased after use");
  assert.equal((await db.query(
    "SELECT count(*)::int AS count FROM v9.audit_events WHERE entity_type='partnership_inquiry' AND entity_id=$1 AND action='partnership_inquiry.email_verified'",
    [inquiry.id],
  )).rows[0].count, 1, "Email verification is audited once");

  const limited = await db.query(submissionQuery.text, submissionQuery.params);
  assert.equal(limited.rows[0].rate_limited, true, "Duplicate institution/email is rate limited");
  assert.equal((await db.query(
    "SELECT count(*)::int AS count FROM v9.partnership_inquiries",
  )).rows[0].count, 1, "Rate limited duplicate is not inserted");

  const nationalContext = {
    ...base,
    institutionName: "Kementerian Contoh",
    institutionType: "government",
    governmentLevel: "national",
    cooperationArea: "policy_coordination",
    cooperationTitle: "Koordinasi program nasional",
    email: "koordinasi@kementerian.example.test",
    rateKey: "kementerian contoh:koordinasi@kementerian.example.test",
    assignedUnit: "secretariat",
    verificationHash: "b".repeat(64),
  };
  const nationalQuery = extractQuery(actionSource, "submitPartnershipInquiry", 0, nationalContext);
  const nationalInsert = await db.query(nationalQuery.text, nationalQuery.params);
  assert.equal(nationalInsert.rows[0].rate_limited, false);
  const national = (await db.query(
    "SELECT assigned_unit FROM v9.partnership_inquiries WHERE reference_no=$1",
    [nationalInsert.rows[0].reference_no],
  )).rows[0];
  assert.equal(national.assigned_unit, "secretariat", "National government coordination is routed to Secretariat");

  const localGovernment = {
    ...base,
    institutionName: "Pemerintah Kabupaten Contoh",
    governmentLevel: "regency_city",
    cooperationArea: "policy_coordination",
    email: "koordinasi@kabupaten.example.test",
    rateKey: "pemerintah kabupaten contoh:koordinasi@kabupaten.example.test",
    assignedUnit: "organisasi",
    verificationHash: "c".repeat(64),
  };
  const localQuery = extractQuery(actionSource, "submitPartnershipInquiry", 0, localGovernment);
  const localInsert = await db.query(localQuery.text, localQuery.params);
  const local = (await db.query(
    "SELECT assigned_unit FROM v9.partnership_inquiries WHERE reference_no=$1",
    [localInsert.rows[0].reference_no],
  )).rows[0];
  assert.equal(local.assigned_unit, "organisasi", "Local government coordination is routed to Organization");

  const updateContext = {
    inquiryId: inquiry.id,
    "identity.organizationId": organization.id,
    "identity.userId": actorId,
    nextStatus: "under_review",
    newAssignedUnit: "usaha",
    reviewNote: "Pemeriksaan awal diterima oleh Sekretariat.",
    dueDiligenceBasis: "",
    nextAction: "Verifikasi kontak dan mandat lembaga.",
    nextActionDate: "2026-12-15",
    verifiedNow: false,
    "current.assigned_unit": "usaha",
    "current.status": "submitted",
    canSecretariatManage: true,
    editableUnits: [],
  };
  const updateQuery = extractQuery(actionSource, "updatePartnershipInquiry", 1, updateContext);
  const updated = await db.query(updateQuery.text, updateQuery.params);
  assert.equal(updated.rows.length, 1);
  const afterReview = (await db.query(
    "SELECT status,next_action,next_action_date FROM v9.partnership_inquiries WHERE id=$1",
    [inquiry.id],
  )).rows[0];
  assert.equal(afterReview.status, "under_review");
  assert.equal(afterReview.next_action, "Verifikasi kontak dan mandat lembaga.");

  const qualifyContext = {
    ...updateContext,
    nextStatus: "qualified",
    reviewNote: "Identitas lembaga dan kewenangan kontak telah diperiksa melalui surat tugas resmi.",
    dueDiligenceBasis: "Surat tugas resmi, direktori dinas, dan konfirmasi kontak melalui kanal institusi diperiksa oleh Sekretariat.",
    nextAction: "Siapkan konsep kerja sama dan ruang lingkup.",
    verifiedNow: true,
    "current.status": "under_review",
  };
  const qualifyQuery = extractQuery(actionSource, "updatePartnershipInquiry", 1, qualifyContext);
  const qualified = await db.query(qualifyQuery.text, qualifyQuery.params);
  assert.equal(qualified.rows.length, 1);
  const verified = (await db.query(
    "SELECT status,due_diligence_basis,due_diligence_verified_by,due_diligence_verified_at FROM v9.partnership_inquiries WHERE id=$1",
    [inquiry.id],
  )).rows[0];
  assert.equal(verified.status, "qualified");
  assert.equal(verified.due_diligence_verified_by, actorId);
  assert.equal(verified.due_diligence_basis, qualifyContext.dueDiligenceBasis);
  assert.ok(verified.due_diligence_verified_at, "Due diligence records human reviewer and timestamp");

  const conversionContext = {
    inquiryId: inquiry.id,
    "identity.organizationId": organization.id,
    "identity.userId": actorId,
  };
  const conversionQuery = extractQuery(actionSource, "convertPartnershipInquiryToProspect", 0, conversionContext);
  await db.exec("ALTER TABLE v9.audit_events ADD CONSTRAINT reject_prospect_conversion CHECK(action <> 'business_partner.prospect_from_inquiry')");
  await assert.rejects(db.query(conversionQuery.text, conversionQuery.params), /reject_prospect_conversion/);
  const afterRollback = (await db.query(
    "SELECT status,business_partner_id FROM v9.partnership_inquiries WHERE id=$1",
    [inquiry.id],
  )).rows[0];
  assert.equal(afterRollback.status, "qualified", "Audit failure rolls back conversion status");
  assert.equal(afterRollback.business_partner_id, null, "Audit failure leaves no linked business partner");
  assert.equal((await db.query(
    "SELECT count(*)::int AS count FROM v9.business_partners",
  )).rows[0].count, 0, "Audit failure leaves no orphan prospect");
  await db.exec("ALTER TABLE v9.audit_events DROP CONSTRAINT reject_prospect_conversion");

  const converted = await db.query(conversionQuery.text, conversionQuery.params);
  assert.equal(converted.rows.length, 1);
  const convertedRow = (await db.query(
    "SELECT status,business_partner_id FROM v9.partnership_inquiries WHERE id=$1",
    [inquiry.id],
  )).rows[0];
  assert.equal(convertedRow.status, "converted");
  assert.ok(convertedRow.business_partner_id);
  const partner = (await db.query(
    "SELECT partner_name,partner_type,status,email,source_label FROM v9.business_partners WHERE id=$1",
    [convertedRow.business_partner_id],
  )).rows[0];
  assert.equal(partner.partner_name, base.institutionName);
  assert.equal(partner.partner_type, "pemerintah");
  assert.equal(partner.status, "prospect", "Public inquiry converts only to CRM prospect, never active partner");
  assert.equal(partner.email, base.email);
  assert.ok(partner.source_label.startsWith("Permohonan kelembagaan KMI-"));

  // An unverified inquiry cannot be promoted even when it is assigned to Business.
  const unverifiedContext = {
    ...base,
    institutionName: "Lembaga Belum Diverifikasi",
    email: "belum.verifikasi@example.test",
    verificationHash: "d".repeat(64),
    rateKey: "lembaga belum diverifikasi:belum.verifikasi@example.test",
  };
  const unverifiedQuery = extractQuery(actionSource, "submitPartnershipInquiry", 0, unverifiedContext);
  const unverifiedInsert = await db.query(unverifiedQuery.text, unverifiedQuery.params);
  const unverifiedId = (await db.query(
    "SELECT id::text AS id FROM v9.partnership_inquiries WHERE reference_no=$1",
    [unverifiedInsert.rows[0].reference_no],
  )).rows[0].id;
  await db.query(
    "UPDATE v9.partnership_inquiries SET status='qualified', due_diligence_basis='Mandat resmi telah diperiksa secara langsung oleh petugas.', due_diligence_verified_by=$2, due_diligence_verified_at=now() WHERE id=$1",
    [unverifiedId, actorId],
  );
  const unverifiedConversionParams = [...conversionQuery.params];
  unverifiedConversionParams[0] = unverifiedId;
  unverifiedConversionParams[6] = unverifiedId;
  const blockedConversion = await db.query(conversionQuery.text, unverifiedConversionParams);
  assert.equal(blockedConversion.rows.length, 0, "Due diligence timestamp is mandatory for CRM promotion");
  assert.equal((await db.query("SELECT count(*)::int AS count FROM v9.business_partners")).rows[0].count, 1);

  // Cross-organization id guessing does not expose or convert another tenant's inquiry.
  const otherOrganization = (await db.query(
    "INSERT INTO v9.organizations(slug,legal_name,short_name) VALUES('other-org','Other Org','Other') RETURNING id",
  )).rows[0].id;
  const foreign = (await db.query(
    `INSERT INTO v9.partnership_inquiries (
      organization_id,institution_name,institution_type,country,coverage_scope,
      coverage_description,contact_name,contact_role,email,cooperation_area,
      cooperation_title,cooperation_summary,assigned_unit,status,
      due_diligence_basis,due_diligence_verified_by,due_diligence_verified_at,consent_version,consented_at
    ) VALUES($1,'Lembaga Tenant Lain','ngo_foundation','Indonesia','national',
      'Wilayah kerja tenant lain','Kontak Tenant','Direktur','foreign@example.test',
      'program_support','Program bersama','Ringkasan program tenant lain','usaha','qualified',
      'Mandat lembaga telah diverifikasi melalui dokumen resmi.',$2,now(),'test-consent-v1',now()) RETURNING id`,
    [otherOrganization, actorId],
  )).rows[0].id;
  const foreignQuery = extractQuery(actionSource, "convertPartnershipInquiryToProspect", 0, {
    inquiryId: foreign,
    "identity.organizationId": organization.id,
    "identity.userId": actorId,
  });
  assert.equal((await db.query(foreignQuery.text, foreignQuery.params)).rows.length, 0);
  assert.equal((await db.query("SELECT count(*)::int AS count FROM v9.business_partners")).rows[0].count, 1);

  const roleCount = (await db.query("SELECT count(*)::int AS count FROM v9.role_assignments")).rows[0].count;
  assert.equal(roleCount, 0, "Public partnership intake never creates internal or external role assignments");
  assert.equal((await db.query("SELECT count(*)::int AS count FROM v9.user_accounts")).rows[0].count, 1, "Intake never creates portal accounts");

  const migration = read("db/migrations/0063_institutional_partnership_intake.sql");
  const publicForm = read("src/components/partnership-inquiry-form.tsx");
  const publicPage = read("src/app/(public)/kemitraan/ajukan/page.tsx");
  const publicOverview = read("src/app/(public)/kemitraan/page.tsx");
  const queue = read("src/app/app/(area)/kemitraan/page.tsx");
  const access = read("src/lib/app-access.ts");
  assert.ok(migration.includes("email_token_hash") && migration.includes("email_verified_at") && migration.includes("due_diligence_verified_at") && migration.includes("due_diligence_basis") && migration.includes("business_partner_id"), "Schema records verification and CRM relation");
  assert.ok(publicForm.includes('name="government_level"') && publicForm.includes('name="coverage_description"') && publicForm.includes('name="contact_role"') && publicForm.includes("resendPartnershipInquiryVerification"), "Public form captures authority and supports safe verification resend");
  assert.ok(publicPage.includes("getPublicSiteSettings()") && publicPage.includes("settings.features.partnerships"), "Public intake respects partnership feature setting");
  assert.ok(publicOverview.includes('href="/kemitraan/ajukan"'), "Partnership overview opens the structured intake form");
  assert.ok(queue.includes('requireIdentity()') && queue.includes('can(identity, "secretariat:read")') && queue.includes('assigned_unit = ANY') && queue.includes("email_verified_at"), "Internal queue is role, assignment and email-verification scoped");
  assert.ok(access.includes('if (path === "/app/kemitraan")'), "Navigation visibility mirrors workspace authorization");
  assert.ok(!/INSERT INTO v9\.role_assignments|government_viewer|ngo_viewer|partner_viewer/.test(actionSource), "Intake actions never grant external portal roles");
  assert.ok(actionSource.includes("email_verified_at = now()") && actionSource.includes("email_token_expires_at > now()") && actionSource.includes("email_token_hash = NULL"), "Only the valid single-use verification action marks email verified and consumes the token");

  console.log("Institutional partnership intake PASS: migration 0063, jurisdiction-aware routing, public validation, duplicate rate limit, role/assignment-scoped triage, due diligence attestation, audit rollback, CRM prospect conversion, tenant isolation and no automatic accounts/roles.");
} finally {
  await db.close();
}
