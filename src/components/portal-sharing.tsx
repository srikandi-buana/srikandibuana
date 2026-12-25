import { BookOpen, Download, Handshake, History, Leaf, ShieldCheck, Trash2 } from "lucide-react";
import { Card, CardHeader, EmptyState, Notice, StatusBadge } from "@/components/ui";
import {
  AUDIENCE_LABEL, DATASET_INFO, aktivitasBerbagiPortal, aktivitasBerbagiPortalUntukPenerima,
  daftarGrantAktifPortal, daftarGrantPortal, muatDatasetPortal,
  type PortalActivityRow, type PortalGrantRow,
} from "@/lib/portal-datasets";

const DATASET_ICON: Record<string, typeof Leaf> = { program: Leaf, statistik: BookOpen, katalog: Handshake };

function tanggalID(value: string): string {
  const date = new Date(value.length === 10 ? value + "T00:00:00" : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}
import { buatGrantPortal, cabutGrantPortal } from "@/app/actions/portal-grants";

function labelMasaBerlaku(grant: PortalGrantRow): string {
  return `${grant.valid_from} s.d. ${grant.valid_until ?? "tanpa batas"}`;
}

function PortalRecipientActivity({ items }: { items: PortalActivityRow[] }) {
  return (
    <Card>
      <CardHeader
        title="Aktivitas akses Anda"
        subtitle="Riwayat izin untuk khalayak Anda — bukan isi dataset; dari audit log, tanpa data simulasi"
        action={<History size={16} className="text-muted2" />}
      />
      {items.length ? (
        <ul className="divide-y divide-line">
          {items.map((item, index) => (
            <li key={`${item.action}-${item.occurred_at}-${index}`} className="flex items-start justify-between gap-3 px-4 py-2.5 text-[11.5px]">
              <span className="min-w-0 text-ink2">
                <strong>{item.action === "portal_grant.created" ? "Izin diberikan" : "Izin dicabut"}</strong>
                {" · "}{item.dataset ? (DATASET_INFO[item.dataset as keyof typeof DATASET_INFO]?.label ?? item.dataset) : "dataset"}
                {item.audience ? ` → ${AUDIENCE_LABEL[item.audience] ?? item.audience}` : ""}
              </span>
              <span className="shrink-0 tabular-nums text-muted2">{new Date(item.occurred_at).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-4 pb-4">
          <EmptyState compact title="Belum ada aktivitas untuk khalayak Anda" body="Pemberian dan pencabutan izin yang relevan dengan jenis akun Anda akan tampil di sini." />
        </div>
      )}
    </Card>
  );
}

/**
 * Panel data yang dibagikan untuk penerima eksternal — hanya dataset yang
 * di-grant untuk khalayak akun ini, masih aktif, dan dalam masa berlaku.
 */
export async function PortalSharedData({ organizationId, audience }: { organizationId: string; audience: string }) {
  const [grants, aktivitasPenerima] = await Promise.all([
    daftarGrantAktifPortal(organizationId, audience),
    aktivitasBerbagiPortalUntukPenerima(organizationId, audience, 5),
  ]);
  if (!grants.length) {
    // Empty state INFORMATIF (arahan redesign §4D): ilustrasi, penjelasan,
    // status akses, dan langkah berikutnya — tanpa data fiktif.
    return (
      <div className="space-y-4">
        <Card>
        <CardHeader
          title="Data yang dibagikan"
          subtitle="Hanya data dengan izin yang masih berlaku untuk penerimanya"
        />
        <div className="px-5 pb-6 pt-2 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[var(--sb-primary-50)] text-[var(--sb-primary)]"><Leaf size={28} /></div>
          <h3 className="mt-4 text-[15px] font-bold text-ink">Belum ada data yang dibagikan kepada Anda</h3>
          <p className="mx-auto mt-1.5 max-w-md text-[12px] leading-relaxed text-muted">
            Organisasi belum memberikan izin berbagi data yang berlaku untuk jenis akun ini.
            Data program, kegiatan, statistik, atau produk tidak pernah ditampilkan sebelum ada izin yang sah —
            ini melindungi anggota dan organisasi.
          </p>
          <div className="mx-auto mt-4 grid max-w-md gap-1.5 rounded-[12px] border border-line bg-paper p-3 text-left text-[11px] text-ink2">
            <div className="flex items-center justify-between"><span>Status akses Anda</span><strong>{AUDIENCE_LABEL[audience] ?? audience}</strong></div>
            <div className="flex items-center justify-between"><span>Sumber data</span><strong>Registry izin organisasi</strong></div>
            <div className="flex items-center justify-between"><span>Pencabutan izin</span><strong>Berlaku seketika</strong></div>
          </div>
          <p className="mx-auto mt-3 max-w-md text-[11.5px] leading-relaxed text-muted2">
            Langkah berikutnya: hubungi administrator organisasi Srikandi Buana untuk mengajukan
            izin berbagi data sesuai tujuan kerja sama Anda. Setelah izin diberikan, data akan
            tampil di halaman ini beserta masa berlakunya.
          </p>
        </div>
        </Card>
        <PortalRecipientActivity items={aktivitasPenerima} />
      </div>
    );
  }

  const panel = await Promise.all(grants.map((grant) => muatDatasetPortal(grant.dataset, organizationId)));
  const berlakuSampai = grants.some((grant) => !grant.valid_until)
    ? "tanpa batas waktu"
    : tanggalID([...grants.map((grant) => grant.valid_until as string)].sort().at(-1) as string);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[.12em] text-muted2">Dataset dibagikan</span><BookOpen size={15} className="text-primary-700" /></div>
          <div className="mt-2 text-[24px] font-bold leading-none tabular-nums text-ink">{grants.length}</div>
          <div className="mt-1 text-[10.5px] text-muted">Izin aktif untuk akun Anda</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[.12em] text-muted2">Masa berlaku s.d.</span><History size={15} className="text-primary-700" /></div>
          <div className="mt-2 text-[14px] font-bold leading-tight text-ink">{berlakuSampai}</div>
          <div className="mt-1 text-[10.5px] text-muted">Pencabutan berlaku seketika</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[.12em] text-muted2">Jenis akses</span><ShieldCheck size={15} className="text-primary-700" /></div>
          <div className="mt-2 text-[14px] font-bold leading-tight text-ink">{AUDIENCE_LABEL[audience] ?? audience}</div>
          <div className="mt-1 text-[10.5px] text-muted">Lingkup ditetapkan organisasi</div>
        </Card>
      </div>

      <nav aria-label="Kategori informasi Anda" className="grid gap-2 sm:grid-cols-3">
        {grants.map((grant) => {
          const Ikon = DATASET_ICON[grant.dataset] ?? Leaf;
          return (
            <a key={grant.id} href={`#dataset-${grant.dataset}`} className="flex items-center gap-2.5 rounded-[13px] border border-line bg-white p-3 transition hover:border-[var(--sb-primary-300)] hover:shadow-[0_10px_24px_-20px_rgba(12,49,27,.5)]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--sb-primary-50)] text-[var(--sb-primary)]"><Ikon size={16} /></span>
              <span className="min-w-0">
                <span className="block truncate text-[12px] font-bold text-ink">{DATASET_INFO[grant.dataset]?.label ?? grant.dataset}</span>
                <span className="block text-[10px] text-muted">Berlaku {labelMasaBerlaku(grant)}</span>
              </span>
            </a>
          );
        })}
      </nav>

      <Card>
        <CardHeader
          title="Mandat akses Anda"
          subtitle="Lingkup data dan masa berlaku yang disetujui organisasi"
          action={<ShieldCheck size={17} className="text-muted2" />}
        />
        <div className="divide-y divide-line">
          {grants.map((grant) => (
            <div key={grant.id} className="px-4 py-3">
              <p className="text-[12.5px] font-semibold text-ink1">
                {DATASET_INFO[grant.dataset]?.label ?? grant.dataset}
              </p>
              <p className="mt-0.5 text-[11.5px] text-ink3">
                Tujuan: {grant.purpose} · Berlaku {labelMasaBerlaku(grant)}
              </p>
            </div>
          ))}
        </div>
      </Card>

      {panel.map((isi) => (
        <div key={isi.dataset} id={`dataset-${isi.dataset}`} className="scroll-mt-24">
        <Card>
          <CardHeader title={isi.label} subtitle={isi.description} />
          {isi.baris.length ? (
            <div className="sb-scroll">
              <table className="sb-table min-w-[560px]">
                <thead>
                  <tr>{isi.kepala.map((judul) => <th key={judul}>{judul}</th>)}</tr>
                </thead>
                <tbody>
                  {isi.baris.map((baris, index) => (
                    <tr key={index}>
                      {isi.kepala.map((judul, kolom) => <td key={judul}>{baris[kolom] ?? "—"}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-4 pb-4">
              <EmptyState compact title="Belum ada data pada dataset ini" body={isi.catatan} />
            </div>
          )}
          <p className="px-4 pb-3 text-[11px] text-ink3">{isi.catatan}</p>
        </Card>
        </div>
      ))}
      <PortalRecipientActivity items={aktivitasPenerima} />
    </div>
  );
}

/**
 * Registry grant dataset untuk pengelola — pendaftaran izin berbagi beserta
 * tujuan, masa berlaku, dan pencabutan.
 */
export async function PortalGrantAdmin({ organizationId }: { organizationId: string }) {
  const grants = await daftarGrantPortal(organizationId);
  const aktivitas = await aktivitasBerbagiPortal(organizationId, 5);
  const jumlahAktif = grants.filter((grant) => grant.status === "active").length;
  const jumlahDicabut = grants.length - jumlahAktif;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[.12em] text-muted2">Izin aktif</span><ShieldCheck size={15} className="text-primary-700" /></div>
          <div className="mt-2 text-[24px] font-bold leading-none tabular-nums text-ink">{jumlahAktif}</div>
          <div className="mt-1 text-[10.5px] text-muted">Grant berlaku untuk penerima</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[.12em] text-muted2">Dicabut</span><Trash2 size={15} className="text-muted2" /></div>
          <div className="mt-2 text-[24px] font-bold leading-none tabular-nums text-ink">{jumlahDicabut}</div>
          <div className="mt-1 text-[10.5px] text-muted">Riwayat izin yang dihentikan</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[.12em] text-muted2">Dataset tersedia</span><BookOpen size={15} className="text-primary-700" /></div>
          <div className="mt-2 text-[24px] font-bold leading-none tabular-nums text-ink">{Object.keys(DATASET_INFO).length}</div>
          <div className="mt-1 text-[10.5px] text-muted">Program · Statistik · Katalog</div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Aktivitas berbagi terakhir" subtitle="Dari audit log organisasi — tanpa data simulasi" action={<History size={16} className="text-muted2" />} />
        {aktivitas.length ? (
          <ul className="divide-y divide-line">
            {aktivitas.map((item, index) => (
              <li key={index} className="flex items-start justify-between gap-3 px-4 py-2.5 text-[11.5px]">
                <span className="min-w-0 text-ink2">
                  <strong>{item.action === "portal_grant.created" ? "Izin diberikan" : "Izin dicabut"}</strong>
                  {" · "}{item.dataset ? (DATASET_INFO[item.dataset as keyof typeof DATASET_INFO]?.label ?? item.dataset) : "dataset"}
                  {item.audience ? ` → ${AUDIENCE_LABEL[item.audience] ?? item.audience}` : ""}
                </span>
                <span className="shrink-0 tabular-nums text-muted2">{new Date(item.occurred_at).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-4 pb-4">
            <EmptyState compact title="Belum ada aktivitas berbagi tercatat" body="Pemberian dan pencabutan izin dataset akan tampil di sini beserta waktu pelaksanaannya." />
          </div>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Aturan berbagi data"
          subtitle="Registry grant dataset — tujuan penggunaan, masa berlaku, dan pencabutan tercatat"
          action={<Download size={17} className="text-muted2" />}
        />
        {grants.length ? (
          <div className="sb-scroll">
            <table className="sb-table min-w-[720px]">
              <thead>
                <tr>
                  <th>Dataset</th><th>Penerima</th><th>Tujuan</th><th>Masa berlaku</th><th>Status</th><th />
                </tr>
              </thead>
              <tbody>
                {grants.map((grant) => (
                  <tr key={grant.id}>
                    <td>{DATASET_INFO[grant.dataset]?.label ?? grant.dataset}</td>
                    <td>{AUDIENCE_LABEL[grant.audience] ?? grant.audience}</td>
                    <td className="max-w-[220px]">{grant.purpose}</td>
                    <td>{labelMasaBerlaku(grant)}</td>
                    <td>
                      <StatusBadge status={grant.status === "active" ? "Berlaku" : "Dicabut"} />
                    </td>
                    <td>
                      {grant.status === "active" ? (
                        <form action={cabutGrantPortal}>
                          <input type="hidden" name="grant_id" value={grant.id} />
                          <button type="submit" className="sb-btn h-8 px-2.5 text-[11.5px] text-red-600">
                            <Trash2 size={12} /> Cabut
                          </button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-4 pb-4">
            <EmptyState
              compact
              title="Belum ada grant tercatat"
              body="Daftarkan izin berbagi dataset melalui formulir di bawah. Tidak ada data yang dibagikan sebelum grant aktif."
            />
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Beri izin berbagi dataset" subtitle="Pilih dataset, khalayak penerima, tujuan, dan masa berlaku" />
        <form action={buatGrantPortal} className="space-y-2 px-4 pb-4">
          <select
            name="dataset"
            required
            className="h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3"
          >
            {(Object.keys(DATASET_INFO) as (keyof typeof DATASET_INFO)[]).map((key) => (
              <option key={key} value={key}>{DATASET_INFO[key].label}</option>
            ))}
          </select>
          <select
            name="audience"
            required
            className="h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3"
          >
            {(Object.keys(AUDIENCE_LABEL) as string[]).map((key) => (
              <option key={key} value={key}>{AUDIENCE_LABEL[key]}</option>
            ))}
          </select>
          <textarea
            name="purpose"
            required
            minLength={3}
            maxLength={300}
            rows={2}
            placeholder="Tujuan penggunaan data (mis. Pemantauan capaian program tahunan)"
            className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[13px] text-ink1 outline-none focus:border-line3"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Berlaku mulai</p>
              <input
                type="date"
                name="valid_from"
                required
                defaultValue={new Date().toISOString().slice(0, 10)}
                className="h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3"
              />
            </div>
            <div>
              <p className="mb-1 text-[11.5px] text-ink3">Berlaku sampai (kosongkan bila tanpa batas)</p>
              <input
                type="date"
                name="valid_until"
                className="h-11 w-full rounded-lg border border-line bg-paper px-3 text-[13px] text-ink1 outline-none focus:border-line3"
              />
            </div>
          </div>
          <button type="submit" className="sb-btn sb-btn-primary">
            Berikan izin berbagi
          </button>
        </form>
      </Card>

      <Notice tone="info" title="Aktivasi portal">
        Halaman portal hanya dapat dibuka setelah fitur Portal Eksternal diaktifkan pada setelan
        fitur Website Studio. Pencabutan izin berlaku seketika bagi penerima.
      </Notice>
    </div>
  );
}
