import { useCallback, useState } from "react";
import {
  ActivityIndicator, Image, Linking, Modal, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router, useFocusEffect } from "expo-router";
import { API_ORIGIN, mobileApi } from "@/api";
import { useAuth } from "@/auth-context";
import { theme } from "@/theme";
import { EmptyState, ErrorNotice, LoadingState, PageHeader } from "@/ui";

type Product = {
  id: string; slug: string; name: string; category: string | null; unit: string;
  price: string; producer: string | null; description: string | null; imageUrl: string | null;
};
type Payload = { ok: true; products: Product[]; categories: string[] };

function priceLabel(value: string) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0
    ? new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount)
    : "Hubungi Sekretariat";
}
function imageUri(value: string | null) {
  if (!value) return null;
  return /^https?:\/\//i.test(value) ? value : API_ORIGIN + (value.startsWith("/") ? value : "/" + value);
}

export default function ProductsScreen() {
  const { status } = useAuth();
  const [data, setData] = useState<Payload | null>(null);
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selected, setSelected] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (q = query, category = selectedCategory) => {
    setLoading(true); setError("");
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (category) params.set("kategori", category);
    try {
      setData(await mobileApi<Payload>("/api/mobile/products" + (params.size ? "?" + params.toString() : "")));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Katalog produk belum dapat dimuat.");
    } finally { setLoading(false); }
  }, [query, selectedCategory]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (status === "signed-out") return <Redirect href="/login" />;

  async function openOrder(product: Product) {
    try { await Linking.openURL(API_ORIGIN + "/produk/" + encodeURIComponent(product.slug)); }
    catch { setError("Halaman produk resmi belum dapat dibuka."); }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <PageHeader
          eyebrow="USAHA ANGGOTA"
          title="Produk pilihan"
          subtitle="Produk yang telah diaktifkan dan dipublikasikan oleh pengurus."
          onBack={() => router.back()}
        />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => void load()}
          placeholder="Cari nama produk..."
          placeholderTextColor={theme.color.muted}
          style={styles.search}
          returnKeyType="search"
        />
        <Pressable onPress={() => void load()} style={({ pressed }) => [styles.searchButton, pressed && styles.pressed]}><Text style={styles.searchButtonText}>Cari produk</Text></Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
        <Pressable onPress={() => { setSelectedCategory(""); void load(query, ""); }} style={[styles.category, !selectedCategory && styles.categoryActive]}>
          <Text style={[styles.categoryText, !selectedCategory && styles.categoryTextActive]}>Semua</Text>
        </Pressable>
        {(data?.categories ?? []).map((item) => (
          <Pressable key={item} onPress={() => { setSelectedCategory(item); void load(query, item); }} style={[styles.category, selectedCategory === item && styles.categoryActive]}>
            <Text style={[styles.categoryText, selectedCategory === item && styles.categoryTextActive]}>{item}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.content}>
        {loading && !data ? <View style={styles.loading}><ActivityIndicator color={theme.color.forest} /></View> :
          data?.products.length ? (
            <View style={styles.grid}>
              {data.products.map((product) => (
                <Pressable key={product.id} onPress={() => setSelected(product)} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
                  {imageUri(product.imageUrl) ? (
                    <Image source={{ uri: imageUri(product.imageUrl) ?? undefined }} style={styles.image} resizeMode="cover" />
                  ) : (
                    <View style={styles.imageFallback}><Text style={styles.imageGlyph}>◈</Text><Text style={styles.imageLabel}>{product.category ?? "Produk anggota"}</Text></View>
                  )}
                  <View style={styles.cardBody}>
                    <Text style={styles.categoryLabel}>{product.category ?? "Produk"}</Text>
                    <Text style={styles.productName} numberOfLines={2}>{product.name}</Text>
                    {!!product.producer && <Text style={styles.producer} numberOfLines={1}>Oleh {product.producer}</Text>}
                    <Text style={styles.price}>{priceLabel(product.price)}</Text>
                    <Text style={styles.unit}>Per {product.unit}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.empty}><Text style={styles.emptyTitle}>{error ? "Katalog tidak tersedia" : "Belum ada produk yang tampil"}</Text><Text style={styles.emptyText}>{error || "Produk pilihan anggota akan hadir setelah disiapkan pengurus."}</Text></View>
          )}
        {!!error && data ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.footnote}>Katalog hanya memuat produk yang disetujui untuk publikasi. Harga pokok dan persediaan internal tidak ditampilkan.</Text>
      </ScrollView>

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.backdrop}>
          <View style={styles.detailSheet}>
            <View style={styles.sheetHandle} />
            {imageUri(selected?.imageUrl ?? null) ? <Image source={{ uri: imageUri(selected?.imageUrl ?? null) ?? undefined }} style={styles.detailImage} resizeMode="cover" /> : null}
            <Text style={styles.categoryLabel}>{selected?.category ?? "Produk anggota"}</Text>
            <Text style={styles.detailTitle}>{selected?.name}</Text>
            {!!selected?.producer && <Text style={styles.producer}>Oleh {selected.producer}</Text>}
            <Text style={styles.detailPrice}>{selected ? priceLabel(selected.price) : ""}</Text>
            {!!selected?.description && <Text style={styles.detailDescription}>{selected.description}</Text>}
            <Text style={styles.unit}>Satuan: {selected?.unit}</Text>
            <Pressable onPress={() => selected && void openOrder(selected)} style={styles.orderButton}>
              <Text style={styles.orderText}>Lihat rincian dan pemesanan resmi</Text>
            </Pressable>
            <Pressable onPress={() => setSelected(null)} style={styles.closeButton}><Text style={styles.closeText}>Tutup</Text></Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  header: { paddingHorizontal: 20, paddingTop: 17, paddingBottom: 12 },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.8 },
  title: { color: theme.color.ink, fontSize: 27, fontWeight: "900", marginTop: 8 },
  subtitle: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 17, marginTop: 6 },
  search: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, paddingHorizontal: 13, color: theme.color.ink, marginTop: 13, fontSize: 11 },
  searchButton: { alignSelf: "flex-end", backgroundColor: theme.color.forest, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, marginTop: 7 },
  searchButtonText: { color: "#FFFFFF", fontSize: 9, fontWeight: "900" },
  categories: { paddingHorizontal: 18, gap: 7, paddingBottom: 11 },
  category: { borderRadius: 20, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, paddingHorizontal: 12, paddingVertical: 7 },
  categoryActive: { backgroundColor: theme.color.forest, borderColor: theme.color.forest },
  categoryText: { color: theme.color.inkSoft, fontSize: 9, fontWeight: "800" },
  categoryTextActive: { color: "#FFFFFF" },
  content: { paddingHorizontal: 16, paddingBottom: 28 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 10 },
  card: { width: "48%", borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, borderRadius: 15, overflow: "hidden" },
  pressed: { opacity: 0.84 },
  image: { width: "100%", height: 115, backgroundColor: theme.color.surfaceSoft },
  imageFallback: { height: 115, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center", gap: 5 },
  imageGlyph: { color: theme.color.forest, fontSize: 26 },
  imageLabel: { color: theme.color.forest, fontSize: 8, fontWeight: "800" },
  cardBody: { padding: 11 },
  categoryLabel: { color: theme.color.primary, fontSize: 8, fontWeight: "900", letterSpacing: 0.7 },
  productName: { color: theme.color.ink, fontSize: 12, fontWeight: "900", lineHeight: 17, marginTop: 5, minHeight: 34 },
  producer: { color: theme.color.muted, fontSize: 8, marginTop: 4 },
  price: { color: theme.color.forest, fontSize: 11, fontWeight: "900", marginTop: 10 },
  unit: { color: theme.color.muted, fontSize: 8, marginTop: 3 },
  loading: { padding: 32, alignItems: "center" },
  empty: { alignItems: "center", padding: 22, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border, borderRadius: 15 },
  emptyTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "900", marginBottom: 6 },
  emptyText: { color: theme.color.muted, fontSize: 10, lineHeight: 15, textAlign: "center" },
  error: { color: theme.color.danger, fontSize: 9, marginTop: 12 },
  footnote: { color: theme.color.muted, fontSize: 9, lineHeight: 14, marginTop: 17, textAlign: "center" },
  backdrop: { flex: 1, backgroundColor: "#00000066", justifyContent: "flex-end" },
  detailSheet: { backgroundColor: theme.color.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 28 },
  sheetHandle: { alignSelf: "center", width: 38, height: 4, borderRadius: 4, backgroundColor: theme.color.border, marginBottom: 16 },
  detailImage: { width: "100%", height: 150, borderRadius: 14, marginBottom: 13 },
  detailTitle: { color: theme.color.ink, fontSize: 20, fontWeight: "900", marginTop: 6 },
  detailPrice: { color: theme.color.forest, fontSize: 15, fontWeight: "900", marginTop: 12 },
  detailDescription: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 18, marginTop: 12 },
  orderButton: { minHeight: 47, backgroundColor: theme.color.forest, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 17 },
  orderText: { color: "#FFFFFF", fontSize: 10, fontWeight: "900" },
  closeButton: { minHeight: 41, alignItems: "center", justifyContent: "center", marginTop: 5 },
  closeText: { color: theme.color.muted, fontSize: 10, fontWeight: "800" }
});
