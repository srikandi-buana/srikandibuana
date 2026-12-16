import { Linking, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { API_ORIGIN } from "@/api";
import { theme } from "@/theme";
import { Card, InfoBanner, PageHeader, RowLink, Screen, SectionHeader } from "@/ui";

const FAQ = [
  { q: "Bagaimana cara masuk dengan akun web?", a: "Gunakan email dan kata sandi yang sama dengan akun Srikandi Buana web. Sesi diverifikasi langsung oleh server." },
  { q: "Bagaimana cara mengubah data profil?", a: "Buka Lainnya → Profil, lalu pilih Edit profil, Tentang & CV, atau Kontribusi saya. Nama legal, nomor anggota, dan status keanggotaan tetap dikelola organisasi." },
  { q: "Mengapa beberapa menu tidak muncul?", a: "Menu dan modul ditampilkan berdasarkan peran, penugasan, dan izin yang divalidasi server. Ini normal untuk menjaga keamanan dan kejelasan akses." },
  { q: "Apa bedanya Komunitas dan Forum?", a: "Komunitas adalah wadah keanggotaan dan kegiatan. Forum adalah ruang percakapan/topik di dalam ekosistem komunitas." },
  { q: "Kenapa notifikasi push belum muncul?", a: "Izin push bersifat opt-in melalui Pengaturan. Token perangkat dapat didaftarkan di sana, tetapi pengiriman native tetap memerlukan konfigurasi FCM/APNs dan belum diverifikasi pada perangkat. Kotak masuk aplikasi tetap dapat digunakan." }
];

export default function HelpScreen() {
  async function open(path: string) {
    try { await Linking.openURL(API_ORIGIN + path); } catch { /* ignore */ }
  }

  return (
    <Screen>
      <PageHeader
        eyebrow="DUKUNGAN"
        title="Pusat bantuan"
        subtitle="Panduan singkat penggunaan aplikasi Srikandi Buana."
        onBack={() => router.back()}
      />

      <SectionHeader title="Panduan cepat" />
      <Card style={styles.faqCard}>
        {FAQ.map((item, index) => (
          <View key={item.q} style={[styles.faqItem, index === FAQ.length - 1 && styles.faqLast]}>
            <Text style={styles.q}>{item.q}</Text>
            <Text style={styles.a}>{item.a}</Text>
          </View>
        ))}
      </Card>

      <SectionHeader title="Informasi resmi" />
      <RowLink icon="doc" title="Syarat & Ketentuan" body="Buka dokumen resmi di web." onPress={() => void open("/syarat")} />
      <RowLink icon="shield" title="Kebijakan Privasi" body="Buka kebijakan privasi organisasi." onPress={() => void open("/kebijakan/privasi")} />
      <RowLink icon="doc" title="Hak data & penutupan akun" body="Lihat prosedur permintaan akses, koreksi, atau penghapusan data." onPress={() => void open("/kebijakan/hak-data-pribadi")} />
      <RowLink icon="message" title="Ajukan permintaan hak data / hapus akun" body="Buka kanal resmi organisasi untuk mengajukan permintaan data pribadi atau penutupan akun." onPress={() => void open("/kontak?tujuan=privasi")} />
      <RowLink icon="message" title="Kontak organisasi" body="Lihat informasi kontak resmi Srikandi Buana." onPress={() => void open("/kontak")} />

      <View style={styles.note}>
        <InfoBanner
          tone="neutral"
          title="Butuh bantuan lebih lanjut?"
          body="Untuk kendala akun, keanggotaan, atau akses peran, hubungi pengelola organisasi melalui kanal resmi yang tercantum di halaman kontak."
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  faqCard: { paddingHorizontal: 16, paddingVertical: 4 },
  faqItem: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: theme.color.border },
  faqLast: { borderBottomWidth: 0 },
  q: { color: theme.color.ink, fontSize: 13, fontWeight: "800", lineHeight: 19 },
  a: { color: theme.color.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  note: { marginTop: 18 }
});
