import { Download, ShieldCheck, Trash2 } from "lucide-react";
import { Card, CardHeader, EmptyState, Notice, StatusBadge } from "@/components/ui";
import {
  AUDIENCE_LABEL, DATASET_INFO, daftarGrantAktifPortal, daftarGrantPortal,
  muatDatasetPortal, type PortalGrantRow,
} from "@/lib/portal-datasets";
import { buatGrantPortal, cabutGrantPortal } from "@/app/actions/portal-grants";

function labelMasaBerlaku(grant: PortalGrantRow): string {
  return `${grant.valid_from} s.d. ${grant.valid_until ?? "tanpa batas"}`;
}

/**
 * Panel data yang dibagikan untuk penerima eksternal — hanya dataset yang
 * di-grant untuk khalayak akun ini, masih aktif, dan dalam masa berlaku.
 */
export async function PortalSharedData({ organizationId, audience }: { organizationId: string; audience: string }) {
  const grants = await daftarGrantAktifPortal(organizationId, audience);
  if (!grants.length) {
    return (
      <Card>
        <CardHeader
          title="Data yang dibagikan"
          subtitle="Hanya data dengan izin yang masih berlaku untuk penerimanya"
        />
        <div className="p-5">
          <EmptyState
            title="Belum ada data yang dibagikan kepada Anda"
            body="Organisasi belum memberikan izin berbagi data yang berlaku untuk jenis akun ini. Data program, kegiatan, anggota, atau produk tidak ditampilkan sebelum ada izin yang sah."
          />
        </div>
      </Card>
    );
  }

  const panel = await Promise.all(grants.map((grant) => muatDatasetPortal(grant.dataset, organizationId)));
  return (
    <div className="space-y-4">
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
        <Card key={isi.dataset}>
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
      ))}
    </div>
  );
}

/**
 * Registry grant dataset untuk pengelola — pendaftaran izin berbagi beserta
 * tujuan, masa berlaku, dan pencabutan.
 */
export async function PortalGrantAdmin({ organizationId }: { organizationId: string }) {
  const grants = await daftarGrantPortal(organizationId);
  return (
    <div className="space-y-4">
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
