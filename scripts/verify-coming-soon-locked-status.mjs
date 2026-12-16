import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const matches = (source, pattern) => pattern.test(source);
const ui = read("../src/components/ui.tsx");
const apps = read("../src/config/apps.ts");
const shell = read("../src/components/app-shell.tsx");
const launcher = read("../src/app/app/(launcher)/page.tsx");
const studio = read("../src/app/studio/page.tsx");
const dashboard = read("../src/app/studio/dashboard/page.tsx");
const data = read("../src/app/studio/data/page.tsx");
const modules = read("../src/app/studio/modul/page.tsx");
const applications = read("../src/app/studio/aplikasi/page.tsx");
const organization = read("../src/app/studio/organisasi/page.tsx");
const workflow = read("../src/app/studio/workflow/page.tsx");
const release = read("../src/app/studio/rilis/page.tsx");
const website = read("../src/app/studio/website/page.tsx");
const theme = read("../src/app/studio/tema/page.tsx");
const portal = read("../src/app/portal/page.tsx");
const notifications = read("../src/app/app/(launcher)/notifikasi/notifikasi-client.tsx");
const fieldNav = read("../src/config/field-nav.ts");
const fieldSection = read("../src/components/field-section.tsx");
const cashBank = read("../src/app/app/(area)/keuangan/kas-bank/page.tsx");
const receivables = read("../src/app/app/(area)/keuangan/piutang-utang/page.tsx");
const accountingSettings = read("../src/app/app/(area)/keuangan/pengaturan/page.tsx");
const bankReconciliation = read("../src/app/app/(area)/keuangan/kas-bank/[cashAccountId]/rekonsiliasi/page.tsx");
const bankPanel = read("../src/components/keuangan/bank-reconciliation-panel.tsx");
const pos = read("../src/app/app/(area)/pos/page.tsx");

assert.match(ui, /export function ComingSoonBadge/);
assert.match(ui, /<LockKeyhole/);
assert.match(ui, /Segera Hadir/);
assert.match(ui, /fitur masih terkunci/);

assert.match(apps, /comingSoon\?: boolean/);
assert.doesNotMatch(apps, /key: "portal"[\s\S]*?comingSoon: true/);
assert.match(apps, /key: "portal"[\s\S]*?berbasis grant dataset dengan masa berlaku/);
assert.match(shell, /a\.comingSoon \?/);
assert.match(shell, /<LockKeyhole/);
assert.match(shell, /item\.comingSoon/);
assert.match(shell, /Segera Hadir/);
assert.match(launcher, /accessibleAppCount = accessibleApps\.filter\(\(app\) => !app\.comingSoon\)/);
assert.match(launcher, /app\.comingSoon \?/);
assert.match(launcher, /<ComingSoonBadge/);

// Dashboard Studio "Tata Letak Beranda" + "Dashboard Builder" (migrasi 0095):
// kini aktif — tata letak kanvas widget Beranda tersimpan per dashboard domain
// (audience) dan per peran di v9.dashboard_layouts, dengan widget bebas (kartu
// tautan kustom), pengaturan urutan/visibilitas/kolom yang diterapkan pada
// render Beranda, serta penghapusan tata letak yang kembali mewarisi susunan
// dasar. Layout hanya mengatur tampilan — kueri data dan pembatasan akses tetap
// diperiksa server per widget; widget bebas adalah kartu tautan, bukan kueri
// bebas.
assert.ok(!/ComingSoonBadge label="Tata Letak Beranda"/.test(dashboard), "Dashboard Studio must no longer mark the home layout as coming soon");
assert.ok(!/ComingSoonBadge label="Dashboard Builder"/.test(dashboard), "Dashboard Studio must no longer mark the builder as coming soon");
assert.ok(!/Widget bebas & layout per peran belum tersedia/.test(dashboard), "Dashboard Studio must no longer deny free widgets and per-role layout");
assert.ok(!/Widget bebas dan layout per peran\/dashboard domain masih belum tersedia/.test(studio), "Studio registry must no longer deny widget and layout availability");
assert.ok(!/comingSoon: "Tata Letak Beranda"/.test(studio), "Studio registry must no longer list the home layout as coming soon");
assert.ok(dashboard.includes("DashboardLayoutEditor"), "Dashboard Studio must render the real builder editor");
assert.ok(dashboard.includes("Widget bebas"), "Dashboard Studio must expose free widgets");
assert.ok(dashboard.includes("per peran"), "Dashboard Studio must expose per-role layout");
const dashboardLayoutsActions = read("../src/app/actions/dashboard-layouts.ts");
const dashboardLayoutSchema = read("../src/lib/dashboard-layout-schema.ts");
const dashboardLayoutsLib = read("../src/lib/dashboard-layouts.ts");
const configRollbackSource = read("../src/app/actions/studio-releases.ts");
const configHistorySchemaSource = read("../src/lib/studio-history-schema.ts");
assert.ok(dashboardLayoutsActions.includes("v9.dashboard_layouts"), "Layout saves must use the real table");
assert.ok(dashboardLayoutsActions.includes("dashboard_layout.settings.updated"), "Layout saves must write an audit event");
assert.ok(dashboardLayoutsActions.includes("dashboard_layout.settings.removed"), "Layout removals must write an audit event");
assert.ok(dashboardLayoutSchema.includes("resolveDashboardLayout"), "Layout resolution must fall back per role and domain");
assert.ok(dashboardLayoutSchema.includes("customWidgets"), "Layout schema must carry free widgets");
assert.ok(dashboardLayoutsLib.includes("v9.dashboard_layouts"), "Layout loader must read the real table");
assert.ok(launcher.includes("resolveDashboardLayout"), "Beranda must apply the saved layout");
assert.ok(launcher.includes("CustomWidgetCard"), "Beranda must render free widgets");
assert.ok(configRollbackSource.includes('"dashboard_layout"'), "Config rollback must restore dashboard layouts");
assert.ok(configHistorySchemaSource.includes("dashboard_layout.settings.updated"), "Config history must list layout changes");
assert.ok(configHistorySchemaSource.includes("dashboard_layout.settings.removed"), "Config history must list layout removals");

// Release Studio "Persetujuan & Pengembalian Perubahan" (migrasi 0094): kini
// aktif — register persetujuan rilis (daftar periksa gerbang, keputusan oleh
// pihak lain selain pengaju, pembatalan oleh pengaju) dan rollback konfigurasi
// (mengembalikan keadaan system_settings/workflow_configurations ke snapshot
// sebelum perubahan sebagai versi baru yang diaudit). Bukan migrasi data —
// batas "riwayat commit/deployment di GitHub & Vercel" tetap dinyatakan.
assert.ok(!/ComingSoonBadge label="Persetujuan & Pengembalian Perubahan"/.test(release), "Release Studio must no longer mark approval & rollback as coming soon");
assert.ok(!/Approval dan rollback belum dikelola Studio/.test(release), "Release Studio must no longer deny managed approval and rollback");
assert.ok(!/comingSoon: "Persetujuan & Pengembalian Perubahan"/.test(studio), "Studio registry must no longer list approval & rollback as coming soon");
assert.ok(release.includes("Persetujuan rilis"), "Release Studio must keep the release approval section");
assert.ok(release.includes("ReleaseApprovalPanel"), "Release Studio must render the real approval register");
assert.ok(release.includes("Rollback berbeda dari migrasi data"), "Release Studio must keep the rollback vs data-migration boundary");
assert.ok(release.includes("Riwayat commit dan deployment tetap diperiksa pada GitHub dan Vercel"), "Release Studio must keep the external release-truth boundary");
const studioReleasesActions = read("../src/app/actions/studio-releases.ts");
const configRollbackButton = read("../src/components/studio/config-rollback-button.tsx");
assert.ok(studioReleasesActions.includes("v9.release_approvals"), "Release approvals must use the real table");
assert.ok(studioReleasesActions.includes("release_approval.requested"), "Approval requests must write an audit event");
assert.ok(studioReleasesActions.includes("release_approval.decided"), "Approval decisions must write an audit event");
assert.ok(studioReleasesActions.includes("release_approval.cancelled"), "Approval cancellations must write an audit event");
assert.ok(studioReleasesActions.includes("studio.config.rollback_applied"), "Config rollback must write an audit event");
assert.ok(studioReleasesActions.includes("requested_by IS DISTINCT FROM"), "Decisions must enforce the requester-is-not-approver rule");
assert.ok(studioReleasesActions.includes("v9.system_settings"), "Rollback must restore the real settings table");
assert.ok(studioReleasesActions.includes("v9.workflow_configurations"), "Rollback must restore workflow configurations");
assert.ok(configRollbackButton.includes("rollbackKonfigurasiStudio"), "History rows must trigger the real rollback action");
assert.ok(configRollbackButton.includes("bukan migrasi data"), "Rollback UI must state it is not data migration");

// Workflow Studio "Pembuat Alur Kerja" (migrasi 0093): kini aktif — konfigurasi
// workflow generik tersimpan per alur (role penyetuju & cadangan, urutan
// tahapan, SLA, ambang nilai, sakelar pengingat), dipakai untuk urutan chip dan
// hitungan lewat SLA/di atas ambang pada antrean, dengan pengingat SLA
// beremail dan audit penuh. Transisi status tetap milik server action domain.
assert.ok(!/ComingSoonBadge label="Pembuat Alur Kerja"/.test(workflow), "Workflow Studio must no longer mark the builder as coming soon");
assert.ok(!/ComingSoonBadge label="Pengatur Alur Kerja"/.test(workflow), "Workflow Studio must no longer carry the setter badge");
assert.ok(!/konfigurasi workflow generik belum tersimpan/i.test(workflow), "Workflow Studio must no longer deny stored workflow configuration");
assert.ok(!/Konfigurasi workflow generik belum tersedia/.test(workflow), "Workflow Studio must no longer deny generic workflow configuration");
assert.ok(!/comingSoon: "Pengatur Alur Kerja"/.test(studio), "Studio registry must no longer list the workflow builder as coming soon");
assert.ok(workflow.includes("Pembuat Alur Kerja"), "Workflow Studio must keep its section name");
assert.ok(workflow.includes("WorkflowConfigurationPanel"), "Workflow Studio must render the real configuration panel");
const workflowConfigLib = read("../src/lib/workflow-config.ts");
const studioWorkflowsActions = read("../src/app/actions/studio-workflows.ts");
const workflowEmailLib = read("../src/lib/workflow-email.ts");
assert.ok(studioWorkflowsActions.includes("v9.workflow_configurations"), "Workflow configuration must use the real table");
assert.ok(studioWorkflowsActions.includes("workflow.configuration_saved"), "Configuration saves must write an audit event");
assert.ok(studioWorkflowsActions.includes("workflow.configuration_reset"), "Configuration resets must write an audit event");
assert.ok(studioWorkflowsActions.includes("workflow.sla_reminder_sent"), "SLA reminders must write an audit event");
assert.ok(workflowConfigLib.includes("orderedStages"), "Queue chips must follow the configured stage order");
assert.ok(workflowConfigLib.includes("stagesSah"), "Stage sets must be validated against each workflow");
assert.ok(workflowEmailLib.includes("sendWorkflowSlaReminderEmail"), "Reminder path must send real emails through the mailer");
assert.ok(studioWorkflowsActions.includes("notifications_enabled"), "Reminder sending must be gated by the notification switch");
// Data Studio "Pembuat Formulir" (migrasi 0088 + rilis studio): kini aktif —
// registry formulir per organisasi (daftar, versi skema, aturan validasi) dan
// ekspor dinamis jawaban CSV tersedia; pembuatan/pengelolaan skema memakai mesin
// 0088 yang sama dengan seksi "Formulir & Pendataan" tiap bidang.
assert.ok(!/ComingSoonBadge label="Pembuat Formulir"/.test(data), "Data Studio must no longer mark the form builder as coming soon");
assert.ok(!/comingSoon: "Pembuat Formulir"/.test(studio), "Studio registry must no longer list the form builder as coming soon");
assert.ok(data.includes("StudioFormRegistry"), "Data Studio must render the organization form registry");
assert.ok(!/Belum ada definisi formulir dinamis/.test(data), "Data Studio must no longer deny that dynamic form definitions exist");
const studioFormRegistry = read("../src/components/studio-form-registry.tsx");
const formExportLib = read("../src/lib/field-form-export.ts");
const formExportRoute = read("../src/app/studio/data/ekspor/[formId]/route.ts");
assert.ok(studioFormRegistry.includes("v9.field_forms"), "Registry must read the real form tables");
assert.ok(studioFormRegistry.includes("v9.field_form_versions"), "Registry must show schema versions");
assert.ok(studioFormRegistry.includes("buildFormExportCsv") === false, "Registry must not duplicate the CSV builder");
assert.ok(formExportLib.includes("buildFormExportCsv"), "Dynamic export must build CSV from versioned answers");
assert.ok(formExportLib.includes("versi_skema"), "Export rows must carry their schema version label");
assert.ok(formExportRoute.includes("text/csv"), "Export route must serve CSV downloads");
assert.ok(formExportRoute.includes("field:"), "Export must enforce field permissions");

// Module Studio "Pengatur Fitur Bidang" (migrasi 0090): kini aktif — sakelar
// submodul per bidang (Dashboard, Rencana, Program, Tugas, Dokumen, Anggaran,
// turunan) tersimpan + diaudit; modul nonaktif hilang dari navigasi dan
// rutenya tidak tersedia.
assert.ok(!/ComingSoonBadge label="Pengatur Fitur Bidang"/.test(modules), "Module Studio must no longer mark submodule toggles as coming soon");
assert.ok(!/Toggle submodul belum tersedia/.test(modules), "Module Studio must no longer deny submodule toggles");
assert.ok(!/Tidak ada penyimpanan untuk sakelar/.test(modules), "Module Studio must no longer deny toggle storage");
assert.ok(!/comingSoon: "Pengatur Fitur Bidang"/.test(studio), "Studio registry must no longer list submodule toggles as coming soon");
assert.ok(modules.includes("ModuleToggleForm"), "Module Studio must render the real toggle controls");
const fieldModulesLib = read("../src/lib/field-modules.ts");
const studioModulesActions = read("../src/app/actions/studio-modules.ts");
const fieldShellChrome = read("../src/components/field-shell-chrome.tsx");
assert.ok(fieldModulesLib.includes("v9.field_module_toggles"), "Toggle state must use the real table");
assert.ok(studioModulesActions.includes("studio.module_toggle.changed"), "Toggle changes must write an audit event");
assert.ok(fieldShellChrome.includes("disabledSections"), "Field navigation must hide disabled submodules");

// Organization Studio "Editor tata kelola" (bagian struktural): kini aktif —
// editor struktur unit (tambah/ubah/nonaktifkan) dengan alasan dan audit;
// jabatan, periode, dan penugasan tetap mengikuti dokumen organisasi.
assert.ok(!/ComingSoonBadge label="Editor tata kelola"/.test(organization), "Organization Studio must no longer mark the unit editor as coming soon");
assert.ok(!/bersifat baca-saja/.test(organization), "Organization Studio must no longer claim read-only");
assert.ok(!/comingSoon: "Editor tata kelola"/.test(studio), "Studio registry must no longer list the unit editor as coming soon");
assert.ok(organization.includes("UnitEditorPanel"), "Organization Studio must render the real unit editor");
const studioUnitsActions = read("../src/app/actions/studio-units.ts");
assert.ok(studioUnitsActions.includes("studio.unit.created"), "Unit creation must write an audit event");
assert.ok(studioUnitsActions.includes("studio.unit.status_changed"), "Unit status changes must write an audit event");

// Application Studio "Template & Duplikasi" (migrasi 0091): kini aktif —
// template aplikasi tersimpan (salinan konfigurasi instance: nama, mandat,
// susunan menu, status modul turunan) dengan penggandaan, pembuatan instance
// dari rute rilis kode, dan susunan menu per instance; semuanya diaudit dan
// mengubah navigasi bidang sungguhan.
assert.ok(!/ComingSoonBadge label="Template & Duplikasi"/.test(applications), "Application Studio must no longer mark templates as coming soon");
assert.ok(!/belum tersedia sebagai operasi tersimpan/.test(applications), "Application Studio must no longer deny persisted template operations");
assert.ok(!/belum dapat diubah/.test(applications), "Application Studio must no longer deny template/instance editing");
assert.ok(!/comingSoon: "Template & Duplikasi"/.test(studio), "Studio registry must no longer list templates as coming soon");
assert.ok(applications.includes("ApplicationTemplatePanel"), "Application Studio must render the real template panel");
assert.ok(applications.includes("InstanceCreateForm"), "Application Studio must render real instance creation");
assert.ok(applications.includes("MenuLayoutEditor"), "Application Studio must render the real menu layout editor");
assert.ok(applications.includes("Daftar rute aplikasi inti"), "Application Studio must keep the core-route boundary statement");
const studioTemplatesActions = read("../src/app/actions/studio-application-templates.ts");
const applicationMenusLib = read("../src/lib/application-menus.ts");
assert.ok(studioTemplatesActions.includes("v9.application_templates"), "Templates must use the real table");
assert.ok(studioTemplatesActions.includes("studio.application.template_created"), "Template creation must write an audit event");
assert.ok(studioTemplatesActions.includes("studio.application.template_duplicated"), "Template duplication must write an audit event");
assert.ok(studioTemplatesActions.includes("studio.application.instance_created"), "Instance creation must write an audit event");
assert.ok(studioTemplatesActions.includes("studio.application.template_applied"), "Template application must write an audit event");
assert.ok(studioTemplatesActions.includes("studio.application.menu_layout_changed"), "Menu layout changes must write an audit event");
assert.ok(applicationMenusLib.includes("v9.application_menu_layouts"), "Menu layout must use the real table");
assert.ok(fieldNav.includes("menuOrder"), "Field navigation must accept the stored menu order");
assert.ok(shell.includes("menuOrder") === false, "Generic app shell must stay free of per-field menu state");
assert.ok(fieldShellChrome.includes("menuOrder"), "Field chrome must apply the stored menu order");

// Website Studio: halaman website kini aktif — badge "Segera Hadir" dihapus.
assert.ok(!/ComingSoonBadge label="Halaman Website"/.test(website), "Website Studio must no longer mark pages as coming soon");
assert.ok(website.includes("Halaman Website"), "Website Studio must keep the pages & history section");
assert.ok(website.includes('id="cms"'), "Website Studio must expose the pages section anchor");
assert.ok(!/comingSoon: "CMS halaman & revisi"/.test(studio), "Studio registry must no longer list pages as coming soon");
assert.ok(studio.includes("Halaman website dan riwayat perubahannya sudah tersedia"), "Studio registry must report pages as available");
assert.doesNotMatch(studio, /comingSoon: "Tata Letak Beranda"/);
assert.doesNotMatch(studio, /comingSoon: "Pengatur Alur Kerja"/);
assert.match(studio, /status: "Tema aktif"/);
assert.match(theme, /WorkspaceDensityEditor/);
assert.match(theme, /getWorkspaceDensity\(identity.organizationId\)/);
assert.doesNotMatch(theme, /ComingSoonBadge/);
assert.doesNotMatch(studio, /comingSoon: "Density per aplikasi"/);
assert.doesNotMatch(studio, /Editor preset dan penyimpanan tema belum aktif/);

// Portal Eksternal (migrasi 0089): kini aktif — registry grant dataset dengan
// tujuan, masa berlaku, dan pencabutan; penerima hanya melihat dataset yang
// di-grant untuk khalayaknya dan masih berlaku (dibuktikan test:portal-grants).
assert.doesNotMatch(portal, /ComingSoonBadge/);
assert.doesNotMatch(portal, /Berbagi data eksternal belum dibuka/);
assert.match(portal, /if \(!siteSettings\.features\.externalPortal\) notFound\(\)/);
assert.ok(portal.includes("PortalSharedData") && portal.includes("PortalGrantAdmin"), "Portal must render the real sharing registry and shared datasets");
const portalSharing = read("../src/components/portal-sharing.tsx");
assert.ok(portalSharing.includes("Aturan berbagi data"), "Sharing rules must stay visible in the grant registry");
const portalGrants = read("../src/app/actions/portal-grants.ts");
const portalDatasets = read("../src/lib/portal-datasets.ts");
assert.ok(portalDatasets.includes("v9.portal_dataset_grants"), "Grant registry must use the real table");
assert.ok(portalDatasets.includes("daftarGrantAktifPortal"), "Recipient access must filter by audience, validity and status");
assert.ok(portalGrants.includes("portal_grant.created"), "Grant creation must write an audit event");
assert.ok(portalGrants.includes("portal_grant.revoked"), "Revocation must write an audit event");
assert.ok(portalSharing.includes("cabutGrantPortal"), "Registry must allow revocation");

assert.doesNotMatch(notifications, /ComingSoonBadge|Notifikasi operasional belum diaktifkan/);
assert.match(notifications, /NotificationReadButton/);
assert.match(notifications, /Notifikasi gagal dimuat/);

// Pembuat Formulir (migrasi 0088): kini aktif — badge "Segera Hadir" dihapus dan
// seksi "Formulir & Pendataan" menyediakan formulir dinamis dengan versi skema
// (versi terbit terkunci, jawaban berlabel versi). Pembuat Formulir level Studio
// Data tetap terkunci.
assert.ok(!/comingSoon: "Pembuat Formulir"/.test(fieldNav), "Field navigation must no longer mark the form builder as coming soon");
assert.ok(!/ComingSoonBadge label="Pembuat Formulir"/.test(fieldSection), "Field section must no longer mark the form builder as coming soon");
assert.ok(!/Form Builder generik belum tersedia/.test(fieldSection), "Field section must no longer say the generic form builder is unavailable");
assert.ok(fieldSection.includes("FieldFormsSection"), "Field section must render the real form-builder section");
const fieldForms = read("../src/components/field-forms-section.tsx");
const fieldFormBuilder = read("../src/components/field-form-builder.tsx");
const fieldFormsActions = read("../src/app/actions/field-forms.ts");
assert.ok(fieldForms.includes("v9.field_form_versions"), "Form schemas must use versioned storage");
assert.ok(fieldForms.includes("field_form_submissions"), "Submissions must store per-version answers");
assert.ok(fieldFormBuilder.includes("simpanSkemaFormulir"), "Schema editor must save through the versioned action");
assert.ok(fieldFormsActions.includes("kirimJawabanFormulir"), "Submission action must validate answers server-side");
assert.ok(fieldFormsActions.includes("field_form.created"), "Form creation must write an audit event");
assert.ok(fieldFormsActions.includes("field_form.version.published"), "Version publishing must write an audit event");
// Anggaran formal & realisasi: kini aktif — badge "Segera Hadir" dihapus dan
// seksi anggaran menampilkan anggaran ditautkan + realisasi dari jurnal posted.
assert.ok(!/comingSoon: "Anggaran formal & realisasi"/.test(fieldNav), "Field navigation must no longer mark budgets as coming soon");
assert.ok(!/ComingSoonBadge label="Anggaran formal & realisasi"/.test(fieldSection), "Field section must no longer mark budgets as coming soon");
assert.ok(!/Belum merupakan anggaran organisasi/.test(fieldSection), "Field section must no longer deny that formal budgets exist");
assert.ok(fieldSection.includes("FieldBudgetSection"), "Field section must render the real budget section");
const fieldBudgets = read("../src/components/field-budget-section.tsx");
const fieldBudgetActions = read("../src/app/actions/field-budgets.ts");
assert.ok(fieldBudgets.includes("v9.field_budget_links"), "Budget relations must use the explicit link table");
assert.ok(fieldBudgets.includes("v9.field_budget_line_programs"), "Budget lines must map to field programs structurally");
assert.ok(fieldBudgets.includes("status = 'posted'"), "Realization must derive from posted journals only");
assert.match(fieldBudgetActions, /tautkanAnggaranBidang/);
assert.match(fieldBudgetActions, /lepasTautanAnggaranBidang/);
assert.match(fieldBudgetActions, /simpanPetaanBarisProgram/);
assert.ok(fieldBudgetActions.includes("field_budget_link.created"), "Budget linking must write an audit event");
assert.ok(fieldBudgetActions.includes("field_budget_link.removed"), "Budget unlinking must write an audit event");
assert.ok(fieldBudgetActions.includes("field_budget_line_program.mapped"), "Line mapping must write an audit event");
assert.ok(fieldBudgetActions.includes("field_budget_line_program.unmapped"), "Line unmapping must write an audit event");
assert.ok(!/comingSoon: "Relasi dokumen bidang"/.test(fieldNav), "Field navigation must no longer mark document relations as coming soon");
assert.ok(!/ComingSoonBadge label="Relasi dokumen bidang"/.test(fieldSection), "Field section must no longer mark document relations as coming soon");
assert.ok(!/Relasi dokumen bidang belum tersedia/.test(fieldSection), "Field section must no longer show the empty document-relations state");
assert.ok(fieldSection.includes("FieldDocumentsSection"), "Field section must render the real document-relations section");
const fieldDocuments = read("../src/components/field-documents-section.tsx");
const fieldDocumentActions = read("../src/app/actions/field-documents.ts");
assert.ok(fieldDocuments.includes("v9.field_document_links"), "Document relations must use the explicit link table");
assert.ok(fieldDocuments.includes("Dokumen yang ditautkan"), "Document section must list explicitly linked documents");
assert.ok(fieldDocuments.includes("Dokumen dari kegiatan bidang ini"), "Document section must list documents sourced from field work");
assert.match(fieldDocumentActions, /tautkanDokumenBidang/);
assert.match(fieldDocumentActions, /lepasTautanDokumenBidang/);
assert.ok(fieldDocumentActions.includes("field_document_link.created"), "Linking must write an audit event");
assert.ok(fieldDocumentActions.includes("field_document_link.removed"), "Unlinking must write an audit event");
assert.match(shell, /Buka pusat notifikasi untuk memuat penugasan aktif/);

assert.doesNotMatch(cashBank, /ComingSoonBadge/);
assert.match(cashBank, /Rekonsiliasi bank aktif/);
assert.doesNotMatch(cashBank, /belum mencocokkan mutasi rekening koran/);
assert.match(bankReconciliation, /Impor mutasi rekening koran/);
assert.match(bankReconciliation, /cariKandidat/);
assert.match(bankPanel, /importMutasiBank/);
assert.match(bankPanel, /Pencocokan hanya menautkan catatan/);
assert.doesNotMatch(receivables, /ComingSoonBadge/);
assert.doesNotMatch(receivables, /belum mencatat faktur/);
assert.doesNotMatch(receivables, /Belum ada sub-ledger pihak ketiga/);
assert.match(receivables, /sub-ledger faktur/i);
assert.match(receivables, /umur tagihan/i);
const invoiceActions = read("../src/app/actions/finance-invoices.ts");
assert.ok(invoiceActions.includes("v9.finance_invoices"), "sub-ledger faktur wajib memakai tabel nyata");
assert.ok(invoiceActions.includes("invoice.created") && invoiceActions.includes("invoice_term.paid") && invoiceActions.includes("invoice.cancelled"), "aksi faktur wajib menulis audit");
assert.doesNotMatch(accountingSettings, /ComingSoonBadge/, "seluruh marker Kontrol akuntansi kini terbuka — badge tidak lagi tersisa");
assert.doesNotMatch(accountingSettings, /Import mutasi bank, pencocokan rekening koran, dan status rekonsiliasi/);
assert.doesNotMatch(accountingSettings, /Rincian Faktur/);
// Pengembalian dana, pembalikan penerimaan, dan sengketa POS: kini aktif —
// register RET-/SGK- pada halaman kuitansi POS + ringkasan penerimaan keuangan.
assert.doesNotMatch(accountingSettings, /Pengembalian dana/);
const paymentReturns = read("../src/app/actions/business-payment-returns.ts");
assert.ok(paymentReturns.includes("v9.business_order_payment_refunds"), "register pengembalian wajib memakai tabel nyata");
assert.ok(paymentReturns.includes("v9.business_order_payment_disputes"), "register sengketa wajib memakai tabel nyata");
assert.ok(paymentReturns.includes("business_order_payment_refund.recorded") && paymentReturns.includes("business_order_payment_dispute.opened") && paymentReturns.includes("business_order_payment_dispute.resolved"), "aksi pengembalian/sengketa wajib menulis audit");
const receiptsPage = read("../src/app/app/(area)/keuangan/penerimaan/page.tsx");
assert.match(receiptsPage, /Pengembalian & sengketa POS/);
const receiptDetail = read("../src/app/app/(area)/pos/penerimaan/[paymentId]/page.tsx");
assert.ok(receiptDetail.includes("PaymentReturnsPanel"), "detail kuitansi wajib merender panel pengembalian");
// Posting jurnal penjualan POS otomatis: kini aktif — setelah pembayaran
// disahkan pemeriksa kedua, jurnal penjualan POS terposting otomatis (migrasi
// 0099) dan kuitansi tetap dokumen terpisah dari jurnal penjualan.
assert.doesNotMatch(accountingSettings, /Posting jurnal penjualan POS/);
const paymentPosting = read("../src/app/actions/business-payment-posting.ts");
assert.ok(paymentPosting.includes("v9.post_business_order_payment_sale_journal"), "pengesahan pembayaran wajib memakai fungsi posting nyata");
assert.ok(receiptDetail.includes("sahkanPembayaranPos"), "detail kuitansi wajib menawarkan pengesahan pembayaran");
const postingMigration = read("../db/migrations/0099_business_order_payment_posting.sql");
assert.ok(postingMigration.includes("post_business_order_payment_sale_journal"), "migrasi 0099 wajib mendefinisikan fungsi posting");
assert.ok(postingMigration.includes("business_order_payment.approved") && postingMigration.includes("finance_journal.posted"), "fungsi posting wajib menulis audit");
assert.ok(postingMigration.includes("Approval requires a second reviewer"), "pemisahan tugas pengesah wajib dipertahankan");
assert.match(pos, /Posting otomatis ke buku besar/);
assert.match(pos, /Kuitansi pembayaran terpisah dari jurnal penjualan/);
assert.doesNotMatch(pos, /ComingSoonBadge/);
// Jurnal penutup tahunan & pengesahan laporan: kini aktif — jurnal TUTUP-YYYY
// menutup saldo pendapatan/beban ke Saldo Dana Operasional (migrasi 0100),
// terpisah dari penguncian periode; persetujuan jurnal = pengesahan laporan.
assert.ok(!/ComingSoonBadge label="Jurnal penutup/.test(accountingSettings), "fitur jurnal penutup tahunan tidak lagi berstatus Coming Soon");
const yearEndAction = read("../src/app/actions/finance-closing.ts");
assert.ok(yearEndAction.includes("v9.finance_journals"), "penutupan tahunan wajib memakai jurnal nyata");
assert.ok(yearEndAction.includes("TUTUP-"), "penutupan tahunan wajib memakai konvensi referensi TUTUP-YYYY");
assert.ok(yearEndAction.includes("finance_journal.draft_created"), "penutupan tahunan wajib menulis audit");
const yearEndMigration = read("../db/migrations/0100_finance_year_end_closing.sql");
assert.ok(yearEndMigration.includes("finance_journals_org_closing_ref_idx"), "migrasi 0100 wajib menjaga satu penutupan per tahun");
assert.ok(yearEndMigration.includes("TUTUP-YYYY"), "guard konvensi TUTUP-YYYY wajib ada");
assert.match(accountingSettings, /FinanceYearEndClosing/);
assert.match(accountingSettings, /FinancePeriodControls/);
assert.match(fieldSection, /FieldSettingsForm/);

// Komitmen belanja, riwayat revisi, & dimensi program/sumber dana jurnal: kini
// aktif — tabel v9.finance_budget_commitments + v9.finance_budget_revisions
// (migrasi 0101), dimensi jurnal program_id/funding_source, dan guard budget
// ter-approve; badge Kontrol akuntansi tetap untuk alur lampiran bukti.
assert.doesNotMatch(accountingSettings, /Anggaran yang disahkan, komitmen belanja/, "marker komitmen & dimensi jurnal tidak lagi tercantum");
const commitmentAction = read("../src/app/actions/finance-budget-commitments.ts");
assert.ok(commitmentAction.includes("v9.finance_budget_commitments"), "aksi komitmen wajib memakai tabel nyata");
assert.ok(commitmentAction.includes("finance_budget_commitment.opened"), "pembuatan komitmen wajib menulis audit");
const commitmentMigration = read("../db/migrations/0101_finance_budget_commitments_dimensions.sql");
assert.ok(commitmentMigration.includes("v9.finance_budget_revisions"), "migrasi 0101 wajib menyediakan riwayat revisi anggaran");
assert.ok(commitmentMigration.includes("validate_finance_journal_budget_link"), "guard budget ter-approve wajib ada");
assert.ok(commitmentMigration.includes("funding_source"), "dimensi sumber dana pada jurnal wajib ada");

// Lampiran bukti transaksi & pengesahan laporan formal: kini aktif — bukti
// berkas/tautan melekat pada jurnal (0102, beku setelah posting), laporan
// disahkan dengan snapshot angka + tanda tangan penandatangan yang dikonfigurasi
// pengurus (Bab 28 — aplikasi tidak mengarang kebijakan).
assert.doesNotMatch(accountingSettings, /Alur lampiran bukti transaksi/, "marker bukti & pengesahan laporan tidak lagi tercantum");
const evidenceAction = read("../src/app/actions/finance-evidence.ts");
assert.ok(evidenceAction.includes("v9.finance_journal_evidence"), "aksi bukti wajib memakai tabel nyata");
assert.ok(evidenceAction.includes("finance_journal_evidence.attached"), "pelampiran bukti wajib menulis audit");
const ratificationAction = read("../src/app/actions/finance-report-ratification.ts");
assert.ok(ratificationAction.includes("v9.finance_report_ratifications"), "aksi pengesahan laporan wajib memakai tabel nyata");
assert.ok(ratificationAction.includes("finance_report_signature.signed"), "tanda tangan laporan wajib menulis audit");
const evidenceMigration = read("../db/migrations/0102_finance_evidence_and_report_ratification.sql");
assert.ok(evidenceMigration.includes("v9.finance_report_signers"), "konfigurasi penandatangan (Bab 28) wajib ada");
assert.ok(evidenceMigration.includes("protect_finance_journal_evidence"), "guard bukti transaksi wajib ada");
assert.match(accountingSettings, /FinanceReportSigners/);
assert.match(accountingSettings, /FinanceYearEndClosing/);

// Tutup buku per periode yang dilaporkan + laporan dikunci (0104, langkah 23):
// penutupan berjangkar pada LPJ sah (rentang persis sama), laporan terkunci,
// jurnal rentang tertutup beku; perbaikan hak akses v9_app (0103).
const bookClosingAction = read("../src/app/actions/finance-book-closing.ts");
assert.ok(bookClosingAction.includes("v9.finance_book_closings"), "aksi tutup buku wajib memakai tabel nyata");
assert.ok(bookClosingAction.includes("finance_book_closing.closed"), "penutupan buku wajib menulis audit");
assert.ok(bookClosingAction.includes("finance_book_closing.reopened"), "pembukaan kembali buku wajib menulis audit");
const bookClosingMigration = read("../db/migrations/0104_finance_report_book_closing.sql");
assert.ok(bookClosingMigration.includes("protect_finance_book_closing"), "guard tutup buku wajib ada");
assert.ok(bookClosingMigration.includes("finance_journals_book_closing_guard"), "pembekuan jurnal pada rentang tertutup wajib ada");
assert.ok(bookClosingMigration.includes("finance_report_ratification_books_guard"), "penguncian laporan wajib ada");
const grantMigration = read("../db/migrations/0103_grant_v9_app_missing_tables.sql");
assert.ok(grantMigration.includes("ALTER DEFAULT PRIVILEGES IN SCHEMA v9"), "hak akses default tabel v9 wajib dipasang");
assert.ok(grantMigration.includes("finance_report_ratifications"), "grant tabel 0102 yang terlewat wajib diperbaiki");
const laporanPage = read("../src/app/app/(area)/keuangan/laporan/page.tsx");
assert.match(laporanPage, /FinanceBookClosing/, "halaman laporan wajib merender panel tutup buku");

console.log("Coming Soon / locked feature indicators: PASS");
