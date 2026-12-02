import { can, type AppIdentity } from "./identity";

export interface ServiceAction {
  key: string;
  group: string;
  label: string;
  href: string;
  create: boolean;
  createHref?: string;
  manage: boolean;
  note: string;
}

/** Navigation only. Destination layouts/actions remain the authorization boundary.
 * No global delete: the record's status, ownership and audit guards must run in its module.
 */
export function getServiceActions(identity: AppIdentity, enabledFields: readonly string[]): ServiceAction[] {
  const actions: ServiceAction[] = [];
  function add(key: string, group: string, label: string, href: string, read: string, write?: string | string[], note = "Pilih catatan di modul untuk melihat dan mengubah sesuai status serta kewenangan.", allowCreate = true) {
    if (!can(identity, read)) return;
    const writable = Boolean(write && (Array.isArray(write) ? write.every(permission => can(identity, permission)) : can(identity, write)));
    actions.push({ key, group, label, href, create: allowCreate && writable, manage: writable, note });
  }
  add('members', 'Organisasi', 'Keanggotaan', '/app/pengurus/anggota', 'organization:read', undefined, 'Verifikasi dan aktivasi diproses pada catatan anggota; bukan membuat akun secara otomatis.');
  add('management-tasks', 'Organisasi', 'Penugasan pengurus', '/app/pengurus/tugas', 'organization:read', 'organization:tasks:write');
  add('letters', 'Sekretariat', 'Surat masuk & keluar', '/app/sekretariat/surat', 'secretariat:read', 'secretariat:letters:write');
  add('meetings', 'Sekretariat', 'Rapat', '/app/sekretariat/rapat', 'secretariat:read', 'secretariat:meetings:write');
  add('minutes', 'Sekretariat', 'Notulen & presensi', '/app/sekretariat/notulen', 'secretariat:read', undefined, 'Pilih rapat yang sudah tercatat untuk mengelola notulen dan kehadiran.');
  add('documents', 'Sekretariat', 'Register dokumen', '/app/sekretariat/dokumen', 'secretariat:read', 'secretariat:documents:write');
  add('templates', 'Sekretariat', 'Generator dokumen', '/app/sekretariat/template', 'secretariat:documents:write', 'secretariat:documents:write');
  add('accounts', 'Keuangan', 'Bagan akun', '/app/keuangan/bagan-akun', 'finance:read', 'finance:accounts:write', 'Buat atau ubah akun draf. Pengarsipan mengikuti izin persetujuan dan histori transaksi.');
  add('cash', 'Keuangan', 'Rekening kas & bank', '/app/keuangan/kas-bank', 'finance:read', 'finance:accounts:write');
  add('journals', 'Keuangan', 'Jurnal', '/app/keuangan/jurnal', 'finance:read', 'finance:journal:write', 'Buat draf, pilih catatan untuk koreksi. Jurnal posted tidak dihapus; koreksi melalui pembalikan.');
  add('budget', 'Keuangan', 'Anggaran', '/app/keuangan/anggaran', 'finance:read', 'finance:budget:write');
  add('periods', 'Keuangan', 'Periode & penguncian', '/app/keuangan/pengaturan', 'finance:read', 'finance:period:write', 'Buat periode; tutup/buka kembali melalui petugas berwenang yang berbeda. Periode tidak dihapus.');
  add('receipts', 'Keuangan', 'Penerimaan & bukti pembayaran', '/app/keuangan/penerimaan', 'finance:read', undefined, 'Telusuri penerimaan dan hubungkan pembayaran dengan jurnal terposting sesuai kewenangan.');
  add('payments', 'Keuangan', 'Pengeluaran', '/app/keuangan/pembayaran', 'finance:read');
  add('contributions', 'Keuangan', 'Iuran & alokasi kontribusi', '/app/keuangan/iuran', 'finance:read', 'finance:journal:write', 'Alokasi dan koreksi dipilih dari penerimaan yang sudah tercatat; tidak membuat penerimaan fiktif.', false);
  add('reports', 'Keuangan', 'Laporan & buku besar', '/app/keuangan/laporan', 'finance:read');
  const fields = ['organisasi', 'pertanian', 'pelatihan', 'usaha'];
  for (const field of fields) {
    if (!enabledFields.includes(field)) continue;
    const base = `/app/bidang/${field}`;
    const read = `field:${field}:read`;
    const group = `Bidang ${field}`;
    for (const [key, label, section, write] of [
      ['workplans', 'Rencana kerja', 'rencana', 'workplan:write'],
      ['programs', 'Program & kegiatan', 'kegiatan', 'program:write'],
      ['tasks', 'Tugas', 'tugas', 'task:write'],
      ['team', 'Penugasan tim', 'tim', 'team:write'],
    ]) add(`${field}-${key}`, group, label, `${base}/${section}`, read, `field:${field}:${write}`);
    // Activities have their own permission, distinct from program creation.
    if (can(identity, read) && can(identity, `field:${field}:activity:write`)) {
      actions.push({ key: `${field}-activities`, group, label: 'Tambah kegiatan', href: `${base}/kegiatan`, create: true, manage: true, note: 'Gunakan formulir kegiatan di modul; tidak memerlukan izin membuat program.' });
    }
    if (can(identity, read) && ['super_admin', 'platform_admin', 'organization_admin', 'chair'].includes(identity.roleKey)) {
      actions.push({ key: `${field}-settings`, group, label: 'Nama & mandat bidang', href: `${base}/pengaturan`, create: false, manage: true, note: 'Editor profil bidang dengan pemeriksaan versi dan audit.' });
    }
  }
  if (enabledFields.includes('pertanian')) add('agriculture', 'Bidang pertanian', 'Lahan, siklus, kunjungan & panen', '/app/bidang/pertanian/data', 'field:pertanian:read', ['field:pertanian:manage', 'field:pertanian:data:write']);
  if (enabledFields.includes('pelatihan')) add('training', 'Bidang pelatihan', 'Pelatihan & peserta', '/app/bidang/pelatihan/data', 'field:pelatihan:read', ['field:pelatihan:manage', 'field:pelatihan:data:write']);
  if (enabledFields.includes('usaha')) {
    add('partnerships', 'Bidang usaha', 'Mitra & kerja sama', '/app/bidang/usaha/data', 'field:usaha:read', ['field:usaha:manage', 'field:usaha:business:write']);
    add('catalog', 'Bidang usaha', 'Produk', '/app/bidang/usaha/katalog', 'field:usaha:read', ['field:usaha:manage', 'field:usaha:business:write']);
    add('inventory', 'Bidang usaha', 'Gudang & mutasi stok', '/app/bidang/usaha/persediaan', 'field:usaha:read', ['field:usaha:manage', 'field:usaha:business:write']);
    add('orders', 'Bidang usaha', 'Pelanggan & pesanan', '/app/bidang/usaha/pesanan', 'field:usaha:read', ['field:usaha:activity:write', 'field:usaha:business:write']);
    add('pos', 'Penjualan', 'Pesanan POS', '/app/pos', 'pos:sell', 'pos:sell', 'Buka formulir pesanan. Pembayaran dan transisi status mengikuti kontrol modul POS; refund belum tersedia.');
  }
  add('files', 'Berkas', 'Unggah & kelola berkas', '/app/berkas', 'files:read', 'files:upload', 'Unggah, lihat, unduh, dan bagikan sesuai lingkup serta izin. Penghapusan massal tidak tersedia.');
  add('profile', 'Akun anggota', 'Profil pribadi', '/app/anggota/profil', 'member:self', 'member:self', 'Ubah profil sendiri melalui modul anggota.', false);
  add('own-tasks', 'Akun anggota', 'Tugas saya', '/app/anggota/tugas', 'member:self', 'member:self', 'Lihat dan perbarui status tugas yang dialokasikan kepada akun Anda.', false);
  add('community', 'Akun anggota', 'Komunitas', '/app/anggota/komunitas', 'member:self', 'member:self', 'Topik dan balasan mengikuti aturan moderasi; lampiran belum tersedia.');
  if (['super_admin', 'platform_admin', 'organization_admin'].includes(identity.roleKey) || identity.roleKey === 'secretary') {
    actions.push({ key: 'website', group: 'Studio', label: 'Konten & pengaturan situs web', href: '/studio/website', create: false, manage: true, note: 'Kelola pengaturan dan konten yang tersedia; bukan CMS halaman bebas.' });
  }
  if (['super_admin', 'platform_admin', 'organization_admin'].includes(identity.roleKey)) {
    actions.push({ key: 'theme', group: 'Studio', label: 'Tema & identitas visual', href: '/studio/tema', create: false, manage: true, note: 'Ubah tema melalui editor yang tersimpan di server.' });
  }
  const createAnchors: Record<string, string> = {
    meetings: 'meeting-title', documents: 'document-title', journals: 'journal-date',
    cash: 'cash-ledger-account', budget: 'budget-code', training: 'training-title',
    catalog: 'new-product-sku', inventory: 'warehouse-code', orders: 'customer-name',
    partnerships: 'partner-name', pos: 'order-customer',
  };
  return actions.map(action => {
    if (!action.create) return action;
    let createHref = action.href;
    if (action.key === 'letters') createHref = '/app/cepat?buat=surat';
    else if (action.key === 'agriculture') createHref = '/app/cepat?buat=lahan';
    else {
      const fieldAnchor = action.key.endsWith('-workplans') ? 'workplan-title'
        : action.key.endsWith('-programs') ? 'program-title'
        : action.key.endsWith('-activities') ? 'activity-title'
        : action.key.endsWith('-tasks') ? 'field-task-title'
        : action.key.endsWith('-team') ? 'team-membership' : null;
      const anchor = createAnchors[action.key] ?? fieldAnchor;
      if (anchor) createHref += '#' + anchor;
    }
    return { ...action, createHref };
  });
}
