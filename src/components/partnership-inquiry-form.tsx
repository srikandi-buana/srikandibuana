"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckCircle2, ClipboardCheck, Landmark, ShieldCheck } from "lucide-react";
import { submitPartnershipInquiry, resendPartnershipInquiryVerification, type PartnershipInquiryState, type PartnershipVerificationResendState } from "@/app/actions/partnership-inquiries";

const initialState: PartnershipInquiryState = { ok: false, message: "" };
const initialResendState: PartnershipVerificationResendState = { ok: false, message: "" };

const unitLabels: Record<string, string> = {
  secretariat: "Sekretariat / Pengurus Pusat",
  organisasi: "Bidang Organisasi",
  pertanian: "Bidang Pertanian & Produksi",
  pelatihan: "Bidang Pemberdayaan & Pelatihan",
  usaha: "Bidang Usaha & Kemitraan",
};

export function PartnershipInquiryForm() {
  const [state, action, pending] = useActionState(submitPartnershipInquiry, initialState);
  const [resendState, resendAction, resendPending] = useActionState(resendPartnershipInquiryVerification, initialResendState);

  if (state.ok) {
    return (
      <section className="rounded-[18px] border border-[#d6e7d8] bg-white p-5 sm:p-7">
        <CheckCircle2 size={30} className="text-[#20834a]" />
        <h2 className="mt-3 font-display text-[22px] font-extrabold text-ink">Pengajuan telah diterima</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-ink2">{state.message}</p>
        <div className="mt-5 rounded-[13px] bg-[#f3f7f2] p-4">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted2">Nomor referensi</div>
          <div className="mt-1 font-mono text-[18px] font-bold tracking-wide text-[#17492d]">{state.referenceNo}</div>
          <div className="mt-3 border-t border-[#dce7db] pt-3">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted2">Penempatan awal untuk ditinjau</div>
            <div className="mt-1 text-[12px] font-semibold text-ink">{unitLabels[state.assignedUnit ?? "secretariat"]}</div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">Penempatan ini merupakan saran awal berdasarkan jenis lembaga dan bidang usulan. Sekretariat dapat mengubahnya sesuai mandat, wilayah kewenangan, dan struktur organisasi.</p>
          </div>
        </div>
        <div className="mt-4 rounded-[13px] border border-line bg-white p-4">
          <div className="text-[11px] font-semibold text-ink">Verifikasi akses email kontak</div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            {state.verificationEmailSent ? <>Server email menerima pesan verifikasi untuk <strong className="text-ink">{state.email}</strong>. Periksa kotak masuk dan folder spam.</> : <>Server email belum mengonfirmasi pengiriman ke <strong className="text-ink">{state.email}</strong>. Gunakan tombol kirim ulang setelah jeda 2 menit.</>} Verifikasi ini hanya memastikan akses ke kotak email; bukan verifikasi jabatan, mandat, atau kewenangan lembaga.
          </p>
          {resendState.message ? (
            <p role="status" className={resendState.ok ? "mt-3 rounded-lg bg-[#f1f7f0] px-3 py-2 text-[10.5px] text-[#24583a]" : "mt-3 rounded-lg bg-[#faf5ed] px-3 py-2 text-[10.5px] text-[#865b24]"}>
              {resendState.message}
            </p>
          ) : null}
          <form action={resendAction} className="mt-3">
            <input type="hidden" name="reference_no" value={state.referenceNo ?? ""} />
            <input type="hidden" name="email" value={state.email ?? ""} />
            <button type="submit" disabled={resendPending} className="sb-btn sb-btn-outline min-h-10 text-[11px] disabled:opacity-60">
              {resendPending ? "Mengirim ulang…" : "Kirim ulang tautan verifikasi"}
            </button>
            <p className="mt-1.5 text-[10px] leading-relaxed text-muted2">Pengiriman ulang dibatasi satu kali setiap 2 menit. Tautan baru akan menggantikan tautan sebelumnya dan berlaku 48 jam.</p>
          </form>
        </div>
        <NoticeBlock />
        <p className="mt-4 text-[12px] leading-relaxed text-muted">Simpan nomor referensi tersebut untuk komunikasi lanjutan. Formulir ini tidak membuat akun, kemitraan aktif, perjanjian, atau akses portal eksternal.</p>
        <Link href="/kemitraan" className="sb-btn sb-btn-outline mt-5 min-h-11">Kembali ke informasi kemitraan</Link>
      </section>
    );
  }

  return (
    <form action={action} className="space-y-6">
      {state.message ? (
        <p role="alert" className="rounded-[12px] border border-[#ecc9c3] bg-[var(--sb-danger-bg)] px-3.5 py-3 text-[12px] text-[var(--sb-danger)]">
          {state.message}
        </p>
      ) : null}

      <div className="pointer-events-none absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="partnership-website-confirm">Website</label>
        <input id="partnership-website-confirm" name="website_url_confirm" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      <section>
        <SectionHeading icon={<Landmark size={16} />} number="01" title="Identitas lembaga" description="Gunakan nama resmi instansi, organisasi, perusahaan, atau lembaga yang mengajukan." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="institution_name" label="Nama resmi lembaga" required>
            <input id="institution_name" name="institution_name" required minLength={2} maxLength={240} className="sb-input" placeholder="Nama instansi / organisasi / perusahaan" />
          </Field>
          <Field id="institution_type" label="Jenis lembaga" required>
            <select id="institution_type" name="institution_type" required defaultValue="" className="sb-input">
              <option value="" disabled>Pilih jenis lembaga</option>
              <option value="government">Pemerintah / kementerian / dinas</option>
              <option value="ngo_foundation">NGO / yayasan / lembaga pembangunan</option>
              <option value="company">Perusahaan / badan usaha</option>
              <option value="buyer">Pembeli / importir / distributor</option>
              <option value="academic">Perguruan tinggi / lembaga riset</option>
              <option value="cooperative">Koperasi</option>
              <option value="community">Organisasi / jaringan komunitas</option>
              <option value="individual">Perwakilan independen / perorangan</option>
              <option value="other">Lainnya</option>
            </select>
          </Field>
          <Field id="government_level" label="Tingkat kewenangan (khusus pemerintah)">
            <select id="government_level" name="government_level" defaultValue="" className="sb-input">
              <option value="">Tidak berlaku / bukan lembaga pemerintah</option>
              <option value="national">Pusat / kementerian / lembaga nasional</option>
              <option value="province">Provinsi</option>
              <option value="regency_city">Kabupaten / kota</option>
              <option value="district">Kecamatan</option>
              <option value="village">Desa / kelurahan</option>
            </select>
            <p className="mt-1 text-[10px] leading-relaxed text-muted2">Wajib dipilih bila jenis lembaga adalah Pemerintah; untuk lembaga lain pilih “Tidak berlaku”.</p>
          </Field>
          <Field id="country" label="Negara" required>
            <input id="country" name="country" required minLength={2} maxLength={120} defaultValue="Indonesia" className="sb-input" />
          </Field>
          <Field id="coverage_scope" label="Cakupan wilayah kerja" required>
            <select id="coverage_scope" name="coverage_scope" required defaultValue="regency_city" className="sb-input">
              <option value="international">Internasional / lintas negara</option>
              <option value="national">Nasional</option>
              <option value="province">Provinsi</option>
              <option value="regency_city">Kabupaten / kota</option>
              <option value="district">Kecamatan</option>
              <option value="village">Desa / kelurahan</option>
              <option value="multi_region">Beberapa wilayah</option>
            </select>
          </Field>
          <Field id="coverage_description" label="Wilayah kewenangan / cakupan program" required full>
            <textarea id="coverage_description" name="coverage_description" required minLength={5} maxLength={1500} rows={3} className="sb-input" placeholder="Contoh: Indonesia; Provinsi ..., Kabupaten ..., kecamatan/desa sasaran; atau negara/wilayah program internasional." />
          </Field>
        </div>
      </section>

      <div className="h-px bg-line" />

      <section>
        <SectionHeading icon={<ShieldCheck size={16} />} number="02" title="Kontak yang berwenang" description="Cantumkan orang yang dapat menjelaskan mandat dan menindaklanjuti pembicaraan kelembagaan." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="contact_name" label="Nama lengkap kontak" required>
            <input id="contact_name" name="contact_name" required minLength={3} maxLength={160} autoComplete="name" className="sb-input" placeholder="Nama perwakilan" />
          </Field>
          <Field id="contact_role" label="Jabatan / kapasitas" required>
            <input id="contact_role" name="contact_role" required minLength={2} maxLength={160} className="sb-input" placeholder="Contoh: Program Manager, Kepala Dinas, Direktur" />
          </Field>
          <Field id="email" label="Email resmi kontak" required>
            <input id="email" name="email" type="email" required maxLength={254} autoComplete="email" className="sb-input" placeholder="nama@lembaga.org" />
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted2">Digunakan untuk tindak lanjut. Mengisi email bukan bukti verifikasi identitas atau kewenangan lembaga.</p>
          </Field>
          <Field id="phone" label="Telepon / WhatsApp">
            <input id="phone" name="phone" type="tel" maxLength={40} autoComplete="tel" className="sb-input" placeholder="+62 ..." />
          </Field>
          <Field id="website" label="Situs resmi lembaga">
            <input id="website" name="website" type="url" maxLength={500} className="sb-input" placeholder="https://..." />
          </Field>
        </div>
      </section>

      <div className="h-px bg-line" />

      <section>
        <SectionHeading icon={<ClipboardCheck size={16} />} number="03" title="Usulan kerja sama" description="Jelaskan ruang kerja sama yang ditawarkan atau dukungan yang dibutuhkan." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="cooperation_area" label="Bidang kerja sama" required>
            <select id="cooperation_area" name="cooperation_area" required defaultValue="" className="sb-input">
              <option value="" disabled>Pilih bidang kerja sama</option>
              <option value="program_support">Program pemberdayaan / pembangunan</option>
              <option value="funding">Pendanaan / hibah / dukungan program</option>
              <option value="technical_assistance">Pendampingan teknis / produksi</option>
              <option value="market_access">Akses pasar / rantai pasok</option>
              <option value="product_purchase">Pembelian hasil / offtake</option>
              <option value="training">Pelatihan / peningkatan kapasitas</option>
              <option value="research">Riset / kajian / pembelajaran</option>
              <option value="certification">Sertifikasi / standar / ketertelusuran</option>
              <option value="policy_coordination">Koordinasi kebijakan / pemerintahan</option>
              <option value="other">Lainnya</option>
            </select>
          </Field>
          <Field id="cooperation_title" label="Judul usulan" required>
            <input id="cooperation_title" name="cooperation_title" required minLength={3} maxLength={240} className="sb-input" placeholder="Ringkas tujuan pembicaraan" />
          </Field>
          <Field id="cooperation_summary" label="Ringkasan tujuan dan rencana kerja" required full>
            <textarea id="cooperation_summary" name="cooperation_summary" required minLength={10} maxLength={5000} rows={4} className="sb-input" placeholder="Latar belakang, tujuan, rencana, wilayah, perkiraan tahapan, dan hasil yang diharapkan." />
          </Field>
          <Field id="contribution_offer" label="Kontribusi yang ditawarkan" full>
            <textarea id="contribution_offer" name="contribution_offer" maxLength={3000} rows={3} className="sb-input" placeholder="Contoh: pendampingan, akses pembeli, pelatihan, riset, pembiayaan, teknologi, atau jaringan." />
          </Field>
          <Field id="requested_support" label="Dukungan yang dibutuhkan dari Srikandi Buana" full>
            <textarea id="requested_support" name="requested_support" maxLength={3000} rows={3} className="sb-input" placeholder="Jelaskan dukungan, koordinasi, data, lokasi, atau pihak yang dibutuhkan." />
          </Field>
          <Field id="expected_beneficiaries" label="Kelompok / penerima manfaat yang dituju" full>
            <textarea id="expected_beneficiaries" name="expected_beneficiaries" maxLength={1500} rows={2} className="sb-input" placeholder="Contoh: kelompok tani perempuan, petani kopi, pelaku usaha, atau desa sasaran." />
          </Field>
        </div>
      </section>

      <div className="rounded-[14px] border border-line bg-[#f7f9f6] p-4">
        <label className="flex items-start gap-2.5 text-[11.5px] leading-relaxed text-ink2">
          <input type="checkbox" name="consent" required className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--sb-primary)]" />
          <span>Saya berwenang menyampaikan informasi ini dan menyetujui data kontak serta usulan lembaga diproses oleh Srikandi Buana untuk peninjauan dan tindak lanjut kemitraan. Saya telah membaca <Link href="/privasi" className="font-semibold text-primary-700 underline">Kebijakan Privasi</Link>.</span>
        </label>
        <p className="mt-2 text-[10px] leading-relaxed text-muted2">Jangan memasukkan data pribadi anggota, dokumen rahasia, nomor identitas sensitif, atau informasi yang belum berhak dibagikan pada tahap awal ini.</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[10.5px] leading-relaxed text-muted2">Pengajuan awal gratis dan belum merupakan persetujuan atau kontrak kerja sama.</p>
        <button type="submit" disabled={pending} aria-busy={pending} className="sb-btn sb-btn-primary min-h-11 disabled:cursor-wait disabled:opacity-60">
          {pending ? "Mengirim pengajuan…" : "Kirim pengajuan kelembagaan"}
        </button>
      </div>
    </form>
  );
}

function SectionHeading({ icon, number, title, description }: { icon: React.ReactNode; number: string; title: string; description: string }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#edf5ed] text-[#24613a]">{icon}</span>
      <div className="min-w-0">
        <div className="text-[9px] font-bold uppercase tracking-[0.18em] text-muted2">Bagian {number}</div>
        <h2 className="mt-0.5 text-[15px] font-bold text-ink">{title}</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">{description}</p>
      </div>
    </div>
  );
}

function Field({ id, label, required = false, full = false, children }: { id: string; label: string; required?: boolean; full?: boolean; children: React.ReactNode }) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label htmlFor={id} className="mb-1.5 block text-[11px] font-semibold text-ink2">
        {label}{required ? <span className="ml-1 text-[var(--sb-danger)]">*</span> : null}
      </label>
      {children}
    </div>
  );
}

function NoticeBlock() {
  return (
    <div className="mt-4 rounded-[12px] border border-[#e1e9dc] bg-[#fbfcfa] p-3 text-[11px] leading-relaxed text-ink2">
      <strong>Penegasan status:</strong> pengajuan ini masih berstatus prospek untuk ditinjau. Status kemitraan resmi hanya dapat ditetapkan setelah pemeriksaan mandat, persetujuan organisasi, dan dokumen kesepakatan yang diperlukan.
    </div>
  );
}
