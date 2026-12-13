import { useCallback, useMemo, useState } from "react";
import {
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { API_ORIGIN, mobileApi } from "@/api";
import { useAuth } from "@/auth-context";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";
import { AppIcon, IconBadge } from "@/icons";
import { BadgePill, EmptyState, ErrorNotice, LoadingState, PageHeader } from "@/ui";

type Product = {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  unit: string;
  price: string;
  producer: string | null;
  description: string | null;
  imageUrl: string | null;
};
type Payload = { ok: true; products: Product[]; categories: string[] };
type SortKey = "relevan" | "termurah" | "termahal" | "nama";

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: "relevan", label: "Relevan" },
  { key: "termurah", label: "Harga terendah" },
  { key: "termahal", label: "Harga tertinggi" },
  { key: "nama", label: "Nama A-Z" }
];

function formatPrice(value: string) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0
    ? new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(amount)
    : "Hubungi Sekretariat";
}

function priceAmount(value: string): number {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : Number.POSITIVE_INFINITY;
}

function imageUri(value: string | null) {
  if (!value) return null;
  return /^https?:\/\//i.test(value) ? value : API_ORIGIN + (value.startsWith("/") ? value : "/" + value);
}

function productUrl(slug: string) {
  return API_ORIGIN + "/produk/" + encodeURIComponent(slug);
}

export default function ProductsScreen() {
  const { status } = useAuth();
  const params = useLocalSearchParams<{ q?: string }>();
  const initialQuery = typeof params.q === "string" ? params.q : "";
  const [data, setData] = useState<Payload | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [sort, setSort] = useState<SortKey>("relevan");
  const [selected, setSelected] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (q: string, category: string) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (category) params.set("kategori", category);
    try {
      setData(await mobileApi<Payload>("/api/mobile/products" + (params.size ? "?" + params.toString() : "")));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Katalog produk belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(submittedQuery, selectedCategory); }, [load, submittedQuery, selectedCategory]));

  const products = useMemo(() => {
    const items = [...(data?.products ?? [])];
    if (sort === "termurah") items.sort((a, b) => priceAmount(a.price) - priceAmount(b.price));
    if (sort === "termahal") items.sort((a, b) => priceAmount(b.price) - priceAmount(a.price));
    if (sort === "nama") items.sort((a, b) => a.name.localeCompare(b.name, "id"));
    return items;
  }, [data?.products, sort]);

  if (status === "signed-out") return <Redirect href="/login" />;

  function submitSearch() {
    setSubmittedQuery(query.trim());
  }

  function pickCategory(category: string) {
    setSelectedCategory(category);
  }

  async function openOrder(product: Product) {
    try {
      await Linking.openURL(productUrl(product.slug));
    } catch {
      setError("Halaman produk resmi belum dapat dibuka.");
    }
  }

  async function shareProduct(product: Product) {
    try {
      await Share.share({
        title: product.name,
        message: `${product.name} - ${formatPrice(product.price)}\n${productUrl(product.slug)}`
      });
    } catch {
      // no-op: user cancelled or share unavailable
    }
  }

  const activeFilters = (submittedQuery ? 1 : 0) + (selectedCategory ? 1 : 0) + (sort !== "relevan" ? 1 : 0);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <LinearGradient colors={["#F8FCFA", "#EEF6F2", "#F7F5EF"]} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={StyleSheet.absoluteFill} />{/* GRADIENT_BG */}
      <ScrollView
        contentContainerStyle={styles.page}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load(submittedQuery, selectedCategory)} tintColor={theme.color.forest} />}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      >
        <View style={styles.header}>
          <PageHeader
            eyebrow="USAHA ANGGOTA"
            title="Marketplace"
            subtitle="Produk pilihan anggota Srikandi Buana yang telah dikurasi dan dipublikasikan."
            onBack={() => router.back()}
          />

          <View style={styles.searchRow}>
            <View style={styles.searchWrap}>
              <AppIcon name="search" color={theme.color.muted} size={18} style={styles.searchIcon} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={() => void submitSearch()}
                placeholder="Cari produk, mis. kopi, kerajinan..."
                placeholderTextColor={theme.color.muted}
                style={styles.search}
                returnKeyType="search"
                accessibilityLabel="Cari produk"
              />
              {query.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hapus pencarian"
                  onPress={() => {
                    setQuery("");
                    setSubmittedQuery("");
                  }}
                  hitSlop={8}
                  style={styles.clearButton}
                >
                  <AppIcon name="close" color={theme.color.muted} size={16} />
                </Pressable>
              ) : null}
            </View>
            <Pressable onPress={() => void submitSearch()} style={({ pressed }) => [styles.searchButtonWrap, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Cari">
              <LinearGradient colors={["#0B8C66", "#066145"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.searchButton}>
                <Text style={styles.searchButtonText}>Cari</Text>
              </LinearGradient>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
            <CategoryChip label="Semua" active={!selectedCategory} onPress={() => void pickCategory("")} />
            {(data?.categories ?? []).map((item) => (
              <CategoryChip key={item} label={item} active={selectedCategory === item} onPress={() => void pickCategory(item)} />
            ))}
          </ScrollView>
        </View>

        <View style={styles.trustStrip}>
          <TrustItem icon="shield" text="Dikurasi pengurus" />
          <TrustItem icon="check" text="Produk anggota" />
          <TrustItem icon="info" text="Harga transparan" />
        </View>

        <View style={styles.toolbar}>
          <View style={styles.toolbarCopy}>
            <Text style={styles.resultCount}>{products.length} produk</Text>
            <Text style={styles.resultHint}>
              {submittedQuery ? `Hasil untuk "${submittedQuery}"` : selectedCategory ? `Kategori ${selectedCategory}` : "Katalog resmi Srikandi Buana"}
            </Text>
          </View>
          {activeFilters > 0 ? (
            <Pressable
              onPress={() => {
                setQuery("");
                setSubmittedQuery("");
                setSelectedCategory("");
                setSort("relevan");
              }}
              accessibilityRole="button"
            >
              <Text style={styles.resetText}>Reset</Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sortRow}>
          {SORTS.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => setSort(item.key)}
              style={[styles.sortChip, sort === item.key && styles.sortChipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: sort === item.key }}
            >
              <Text style={[styles.sortText, sort === item.key && styles.sortTextActive]}>{item.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {loading && !data ? (
          <LoadingState label="Memuat katalog produk..." />
        ) : products.length ? (
          <View style={styles.grid}>
            {products.map((product) => (
              <ProductCard key={product.id} product={product} onPress={() => setSelected(product)} />
            ))}
          </View>
        ) : (
          <EmptyState
            icon="workspace"
            title={error ? "Katalog belum tersedia" : "Produk tidak ditemukan"}
            body={error || (submittedQuery || selectedCategory ? "Coba kata kunci lain atau pilih kategori berbeda." : "Produk pilihan anggota akan tampil setelah dikurasi dan dipublikasikan pengurus.")}
            actionLabel={submittedQuery || selectedCategory ? "Lihat semua produk" : "Muat ulang"}
            onAction={() => {
              if (submittedQuery || selectedCategory) {
                setQuery("");
                setSubmittedQuery("");
                setSelectedCategory("");
              } else {
                void load(submittedQuery, selectedCategory);
              }
            }}
          />
        )}

        {!!error && data ? <ErrorNotice message={error} onRetry={() => void load(submittedQuery, selectedCategory)} /> : null}

        <View style={styles.footerNote}>
          <IconBadge name="shield" size={16} badgeSize={32} background={theme.color.primarySoft} color={theme.color.forest} />
          <Text style={styles.footerText}>
            Katalog menampilkan produk yang disetujui untuk publikasi. Harga pokok dan persediaan internal tidak ditampilkan.
          </Text>
        </View>
      </ScrollView>

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={styles.backdrop}>
          <Pressable style={styles.dismiss} onPress={() => setSelected(null)} accessibilityLabel="Tutup detail produk" />
          <View style={styles.sheet}>
            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
              <View style={styles.sheetHandle} />
              {selected ? <ProductDetail product={selected} onOrder={() => void openOrder(selected)} onShare={() => void shareProduct(selected)} onClose={() => setSelected(null)} /> : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function CategoryChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }} style={({ pressed }) => [styles.category, active && styles.categoryActive, pressed && styles.pressed]}>
      <Text style={[styles.categoryText, active && styles.categoryTextActive]}>{label}</Text>
    </Pressable>
  );
}

function TrustItem({ icon, text }: { icon: "shield" | "check" | "info"; text: string }) {
  return (
    <View style={styles.trustItem}>
      <AppIcon name={icon} size={14} color={theme.color.forest} style={styles.trustIcon} />
      <Text style={styles.trustText}>{text}</Text>
    </View>
  );
}

function ProductCard({ product, onPress }: { product: Product; onPress: () => void }) {
  const uri = imageUri(product.imageUrl);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`Lihat produk ${product.name}`}>
      <View style={styles.imageWrap}>
        {uri ? (
          <Image source={{ uri }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={styles.imageFallback}>
            <Text style={styles.imageGlyph}>◈</Text>
            <Text style={styles.imageLabel}>{product.category ?? "Produk"}</Text>
          </View>
        )}
        <View style={styles.cardBadge}>
          <Text style={styles.cardBadgeText}>Resmi</Text>
        </View>
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.categoryLabel}>{product.category ?? "Produk anggota"}</Text>
        <Text style={styles.productName} numberOfLines={2}>{product.name}</Text>
        <Text style={styles.producer} numberOfLines={1}>{product.producer ? `Oleh ${product.producer}` : "Srikandi Buana"}</Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatPrice(product.price)}</Text>
        </View>
        <Text style={styles.unit}>per {product.unit}</Text>
      </View>
    </Pressable>
  );
}

function ProductDetail({ product, onOrder, onShare, onClose }: { product: Product; onOrder: () => void; onShare: () => void; onClose: () => void }) {
  const uri = imageUri(product.imageUrl);
  return (
    <View>
      {uri ? (
        <Image source={{ uri }} style={styles.detailImage} resizeMode="cover" />
      ) : (
        <View style={styles.detailImageFallback}>
          <Text style={styles.detailImageGlyph}>◈</Text>
          <Text style={styles.detailImageLabel}>{product.category ?? "Produk anggota"}</Text>
        </View>
      )}

      <View style={styles.detailBody}>
        <View style={styles.detailTopRow}>
          <BadgePill label={product.category ?? "Produk anggota"} tone="info" />
          <BadgePill label="Terkurasi resmi" tone="success" />
        </View>

        <Text style={styles.detailTitle}>{product.name}</Text>
        <Text style={styles.detailProducer}>{product.producer ? `Oleh ${product.producer}` : "Dipublikasikan oleh Srikandi Buana"}</Text>

        <View style={styles.detailPriceBox}>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailPriceLabel}>Harga</Text>
            <Text style={styles.detailPrice}>{formatPrice(product.price)}</Text>
          </View>
          <View style={styles.detailUnitBox}>
            <Text style={styles.detailUnitLabel}>Satuan</Text>
            <Text style={styles.detailUnitValue}>{product.unit}</Text>
          </View>
        </View>

        {!!product.description && (
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionBlockTitle}>Deskripsi produk</Text>
            <Text style={styles.detailDescription}>{product.description}</Text>
          </View>
        )}

        <View style={styles.sectionBlock}>
          <Text style={styles.sectionBlockTitle}>Informasi penjual</Text>
          <View style={styles.sellerRow}>
            <IconBadge name="profile" size={18} badgeSize={40} />
            <View style={styles.sellerCopy}>
              <Text style={styles.sellerName}>{product.producer || "Srikandi Buana"}</Text>
              <Text style={styles.sellerMeta}>Produk anggota yang telah dipublikasikan melalui Srikandi Buana.</Text>
            </View>
          </View>
        </View>

        <View style={styles.assuranceRow}>
          <Assurance icon="shield" label="Dikurasi" />
          <Assurance icon="check" label="Publikasi resmi" />
          <Assurance icon="info" label="Info transparan" />
        </View>

        <Pressable onPress={onOrder} style={({ pressed }) => [styles.orderButtonWrap, pressed && styles.pressed]} accessibilityRole="button">
          <LinearGradient colors={["#0B8C66", "#066145"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.orderButton}>
            <Text style={styles.orderText}>Lihat rincian & pemesanan resmi</Text>
          </LinearGradient>
        </Pressable>
        <View style={styles.secondaryActions}>
          <Pressable onPress={onShare} style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]} accessibilityRole="button">
            <Text style={styles.secondaryActionText}>Bagikan</Text>
          </Pressable>
          <Pressable onPress={onClose} style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]} accessibilityRole="button">
            <Text style={styles.secondaryActionText}>Tutup</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Assurance({ icon, label }: { icon: "shield" | "check" | "info"; label: string }) {
  return (
    <View style={styles.assuranceItem}>
      <AppIcon name={icon} size={14} color={theme.color.forest} />
      <Text style={styles.assuranceLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  page: { paddingBottom: 28 },
  header: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 8 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  searchWrap: {
    flex: 1,
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center"
  },
  searchIcon: { marginRight: 4 },
  search: { flex: 1, color: theme.color.ink, fontSize: 14, minHeight: 48, paddingVertical: 10 },
  clearButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  searchButtonWrap: { borderRadius: 16, overflow: "hidden" },
  searchButton: { minHeight: 50, paddingHorizontal: 18, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  searchButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  categories: { paddingTop: 14, paddingBottom: 4, gap: 8 },
  category: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, backgroundColor: theme.color.surface, borderWidth: 1, borderColor: theme.color.border },
  categoryActive: { backgroundColor: theme.color.forestDeep, borderColor: theme.color.forestDeep },
  categoryText: { color: theme.color.inkSoft, fontSize: 12, fontWeight: "700" },
  categoryTextActive: { color: "#FFFFFF" },
  trustStrip: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 },
  trustItem: { flexDirection: "row", alignItems: "center", backgroundColor: theme.color.primarySoft, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999 },
  trustIcon: { marginRight: 2 },
  trustText: { color: theme.color.forest, fontSize: 11, fontWeight: "700" },
  toolbar: { paddingHorizontal: 20, paddingTop: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 },
  toolbarCopy: { flex: 1 },
  resultCount: { color: theme.color.ink, fontSize: 20, fontWeight: "800" },
  resultHint: { color: theme.color.muted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  resetText: { color: theme.color.primary, fontSize: 12, fontWeight: "800", paddingTop: 4 },
  sortRow: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, gap: 8 },
  sortChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: theme.color.surfaceSoft, borderWidth: 1, borderColor: theme.color.border },
  sortChipActive: { backgroundColor: "#FFF8E7", borderColor: "#ECDDAA" },
  sortText: { color: theme.color.inkSoft, fontSize: 11, fontWeight: "700" },
  sortTextActive: { color: "#7A5600" },
  grid: { paddingHorizontal: 20, paddingTop: 10, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 12 },
  card: { width: "48%", backgroundColor: theme.color.surface, borderRadius: 20, borderWidth: 1, borderColor: theme.color.border, overflow: "hidden" },
  pressed: { opacity: 0.86 },
  imageWrap: { position: "relative" },
  image: { width: "100%", height: 150, backgroundColor: theme.color.surfaceSoft },
  imageFallback: { width: "100%", height: 150, backgroundColor: "#EDF6F1", alignItems: "center", justifyContent: "center", padding: 16 },
  imageGlyph: { color: theme.color.forest, fontSize: 30, marginBottom: 8 },
  imageLabel: { color: theme.color.forest, fontSize: 11, fontWeight: "700", textAlign: "center" },
  cardBadge: { position: "absolute", top: 10, left: 10, backgroundColor: "rgba(255,255,255,0.94)", paddingHorizontal: 8, paddingVertical: 5, borderRadius: 999 },
  cardBadgeText: { color: theme.color.forest, fontSize: 9, fontWeight: "800" },
  cardBody: { padding: 12 },
  categoryLabel: { color: theme.color.primary, fontSize: 10, fontWeight: "800", letterSpacing: 0.3 },
  productName: { color: theme.color.ink, fontSize: 14, fontWeight: "800", lineHeight: 20, marginTop: 6, minHeight: 40 },
  producer: { color: theme.color.muted, fontSize: 11, marginTop: 5, lineHeight: 16 },
  priceRow: { marginTop: 12 },
  price: { color: theme.color.forest, fontSize: 15, fontWeight: "900", lineHeight: 20 },
  unit: { color: theme.color.muted, fontSize: 11, marginTop: 4 },
  footerNote: { marginHorizontal: 20, marginTop: 20, padding: 14, backgroundColor: theme.color.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.color.border, flexDirection: "row", alignItems: "flex-start", gap: 10 },
  footerText: { flex: 1, color: theme.color.inkSoft, fontSize: 12, lineHeight: 18 },
  backdrop: { flex: 1, backgroundColor: "rgba(16,35,28,0.38)", justifyContent: "flex-end" },
  dismiss: { flex: 1 },
  sheet: { maxHeight: "92%", backgroundColor: theme.color.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: theme.color.border },
  sheetHandle: { alignSelf: "center", width: 42, height: 4, borderRadius: 2, backgroundColor: "#D7E4DE", marginTop: 10, marginBottom: 10 },
  detailImage: { width: "100%", height: 280, backgroundColor: theme.color.surfaceSoft },
  detailImageFallback: { width: "100%", height: 240, backgroundColor: "#EDF6F1", alignItems: "center", justifyContent: "center", padding: 24 },
  detailImageGlyph: { color: theme.color.forest, fontSize: 42, marginBottom: 10 },
  detailImageLabel: { color: theme.color.forest, fontSize: 13, fontWeight: "700" },
  detailBody: { padding: 20, paddingBottom: 28 },
  detailTopRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  detailTitle: { color: theme.color.ink, fontSize: 28, lineHeight: 34, fontWeight: "800", marginTop: 14 },
  detailProducer: { color: theme.color.muted, fontSize: 13, lineHeight: 19, marginTop: 8 },
  detailPriceBox: { marginTop: 18, padding: 16, backgroundColor: theme.color.primarySoft, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: 16 },
  detailPriceLabel: { color: theme.color.forest, fontSize: 11, fontWeight: "700" },
  detailPrice: { color: theme.color.forestDeep, fontSize: 24, lineHeight: 30, fontWeight: "900", marginTop: 4 },
  detailUnitBox: { paddingLeft: 16, borderLeftWidth: 1, borderLeftColor: "#CFE1D8" },
  detailUnitLabel: { color: theme.color.muted, fontSize: 11, fontWeight: "700" },
  detailUnitValue: { color: theme.color.ink, fontSize: 14, fontWeight: "800", marginTop: 4 },
  sectionBlock: { marginTop: 20 },
  sectionBlockTitle: { color: theme.color.ink, fontSize: 15, fontWeight: "800", marginBottom: 10 },
  detailDescription: { color: theme.color.inkSoft, fontSize: 14, lineHeight: 22 },
  sellerRow: { flexDirection: "row", alignItems: "flex-start" },
  sellerCopy: { flex: 1, marginLeft: 12 },
  sellerName: { color: theme.color.ink, fontSize: 14, fontWeight: "800" },
  sellerMeta: { color: theme.color.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  assuranceRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 20 },
  assuranceItem: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: theme.color.surfaceSoft, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999 },
  assuranceLabel: { color: theme.color.inkSoft, fontSize: 11, fontWeight: "700" },
  orderButtonWrap: { marginTop: 24, borderRadius: 16, overflow: "hidden" },
  orderButton: { minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  orderText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  secondaryActions: { flexDirection: "row", gap: 10, marginTop: 10 },
  secondaryAction: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: theme.color.border, backgroundColor: theme.color.surface, alignItems: "center", justifyContent: "center" },
  secondaryActionText: { color: theme.color.inkSoft, fontSize: 13, fontWeight: "700" }
});
