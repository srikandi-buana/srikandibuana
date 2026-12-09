"use client";

import { useEffect, useRef, useState } from "react";

export interface AlamatLengkapValue {
  province: string;
  regency: string;
  district: string;
  village: string;
  postalCode: string;
  detail: string;
}

export const EMPTY_ALAMAT: AlamatLengkapValue = {
  province: "",
  regency: "",
  district: "",
  village: "",
  postalCode: "",
  detail: "",
};

/** Merangkai nilai terstruktur menjadi satu baris alamat gaya label pengiriman. */
export function composeAlamatText(value: AlamatLengkapValue): string {
  const parts = [
    value.detail.trim(),
    value.village.trim() ? `Desa/Kel. ${value.village.trim()}` : "",
    value.district.trim() ? `Kec. ${value.district.trim()}` : "",
    value.regency.trim(),
    value.province.trim(),
  ].filter(Boolean);
  const pos = value.postalCode.trim();
  if (!parts.length) return "";
  return `${parts.join(", ")}${pos ? `, ${pos}` : ""}`;
}

interface WilayahOption {
  code: string;
  name: string;
  postalCode?: string;
}

const optionCache = new Map<string, WilayahOption[]>();

async function fetchOptions(level: string, parent: string): Promise<WilayahOption[]> {
  const key = `${level}:${parent}`;
  const cached = optionCache.get(key);
  if (cached) return cached;
  const query = parent ? `?level=${level}&parent=${encodeURIComponent(parent)}` : `?level=${level}`;
  const response = await fetch(`/api/wilayah${query}`, { cache: "force-cache" });
  if (!response.ok) throw new Error(`wilayah_${response.status}`);
  const payload = (await response.json()) as { items?: WilayahOption[] };
  const items = Array.isArray(payload.items) ? payload.items : [];
  optionCache.set(key, items);
  return items;
}

const labelCls = "mb-1 block text-[11.5px] font-semibold text-ink2";
const selectCls =
  "h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[12px] text-ink outline-none transition focus:border-primary-500 disabled:cursor-not-allowed disabled:bg-paper disabled:text-muted";

interface LevelSelectProps {
  label: string;
  id: string;
  value: string;
  options: WilayahOption[];
  loading: boolean;
  disabled: boolean;
  required: boolean;
  placeholder: string;
  onChange: (option: WilayahOption | null) => void;
}

function LevelSelect({ label, id, value, options, loading, disabled, required, placeholder, onChange }: LevelSelectProps) {
  return (
    <div>
      <label htmlFor={id} className={labelCls}>
        {label}
        {required ? <span className="text-[var(--sb-danger)]"> *</span> : null}
      </label>
      <select
        id={id}
        className={selectCls}
        value={value}
        disabled={disabled || loading}
        required={required}
        onChange={(event) => {
          const option = options.find((item) => item.code === event.target.value) ?? null;
          onChange(option);
        }}
      >
        <option value="">{loading ? "Memuat…" : placeholder}</option>
        {options.map((option) => (
          <option key={option.code} value={option.code}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export interface AlamatLengkapInputProps {
  /** Nama input tersembunyi berisi alamat rangkai (mis. "alamat" / "address"). */
  name?: string;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  value?: AlamatLengkapValue;
  defaultValue?: Partial<AlamatLengkapValue>;
  onChange?: (value: AlamatLengkapValue) => void;
  detailRows?: number;
}

/**
 * Formulir alamat lengkap ala alamat pos/pengiriman: dropdown bertingkat
 * Provinsi → Kabupaten/Kota → Kecamatan → Desa/Kelurahan (kode pos terisi
 * otomatis), plus detail jalan/nomor/dusun. Bila daftar wilayah gagal dimuat,
 * otomatis beralih ke isian teks biasa agar formulir tetap dapat diisi.
 */
export function AlamatLengkapInput({
  name,
  label = "Alamat lengkap",
  required = true,
  disabled = false,
  value,
  defaultValue,
  onChange,
  detailRows = 2,
}: AlamatLengkapInputProps) {
  const isControlled = value !== undefined;
  const [internal, setInternal] = useState<AlamatLengkapValue>(() => ({ ...EMPTY_ALAMAT, ...defaultValue }));
  const current = isControlled ? value : internal;

  const [provinces, setProvinces] = useState<WilayahOption[]>([]);
  const [regencies, setRegencies] = useState<WilayahOption[]>([]);
  const [districts, setDistricts] = useState<WilayahOption[]>([]);
  const [villages, setVillages] = useState<WilayahOption[]>([]);
  const [codes, setCodes] = useState({ province: "", regency: "", district: "", village: "" });
  const [loadingLevel, setLoadingLevel] = useState<string>("");
  const [fallback, setFallback] = useState(false);
  const resolved = useRef({ province: false, regency: false, district: false, village: false });

  function update(patch: Partial<AlamatLengkapValue>) {
    const next = { ...current, ...patch };
    if (!isControlled) setInternal(next);
    onChange?.(next);
  }

  // Muat provinsi sekali; gagal → mode teks.
  useEffect(() => {
    let alive = true;
    fetchOptions("provinces", "")
      .then((items) => {
        if (alive) setProvinces(items);
      })
      .catch(() => {
        if (alive) setFallback(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Rantai resolusi praisi: nama tersimpan → kode opsi → muat anak berikutnya.
  useEffect(() => {
    if (fallback || !provinces.length) return;
    if (codes.province) return;
    const match = provinces.find((item) => item.name === current.province);
    if (match) setCodes((prev) => ({ ...prev, province: match.code }));
    else if (current.province) setFallback(true); // nama tersimpan tak dikenal → tetap pakai teks
    resolved.current.province = true;
  }, [fallback, provinces, codes.province, current.province]);

  useEffect(() => {
    if (fallback || !codes.province) return;
    let alive = true;
    setLoadingLevel("regencies");
    fetchOptions("regencies", codes.province)
      .then((items) => {
        if (!alive) return;
        setRegencies(items);
        setLoadingLevel("");
        const match = items.find((item) => item.name === current.regency);
        if (match) setCodes((prev) => ({ ...prev, regency: match.code }));
      })
      .catch(() => {
        if (alive) {
          setLoadingLevel("");
          setFallback(true);
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codes.province]);

  useEffect(() => {
    if (fallback || !codes.regency) return;
    let alive = true;
    setLoadingLevel("districts");
    fetchOptions("districts", codes.regency)
      .then((items) => {
        if (!alive) return;
        setDistricts(items);
        setLoadingLevel("");
        const match = items.find((item) => item.name === current.district);
        if (match) setCodes((prev) => ({ ...prev, district: match.code }));
      })
      .catch(() => {
        if (alive) {
          setLoadingLevel("");
          setFallback(true);
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codes.regency]);

  useEffect(() => {
    if (fallback || !codes.district) return;
    let alive = true;
    setLoadingLevel("villages");
    fetchOptions("villages", codes.district)
      .then((items) => {
        if (!alive) return;
        setVillages(items);
        setLoadingLevel("");
        const match = items.find((item) => item.name === current.village);
        if (match) {
          setCodes((prev) => ({ ...prev, village: match.code }));
          if (!current.postalCode && match.postalCode) update({ postalCode: match.postalCode });
        }
      })
      .catch(() => {
        if (alive) {
          setLoadingLevel("");
          setFallback(true);
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codes.district]);

  const hidden = name ? <input type="hidden" name={name} value={composeAlamatText(current)} /> : null;

  if (fallback) {
    return (
      <div>
        {hidden}
        <div className="mb-1.5">
          <div className="text-[11.5px] font-semibold text-ink2">{label}</div>
          <p className="text-[10.5px] text-muted">Daftar wilayah tidak dapat dimuat — isi alamat secara manual.</p>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {(
            [
              ["province", "Provinsi"],
              ["regency", "Kabupaten / Kota"],
              ["district", "Kecamatan"],
              ["village", "Desa / Kelurahan"],
            ] as const
          ).map(([field, fieldLabel]) => (
            <div key={field}>
              <label htmlFor={`alamat-${field}-text`} className={labelCls}>
                {fieldLabel}
                {required ? <span className="text-[var(--sb-danger)]"> *</span> : null}
              </label>
              <input
                id={`alamat-${field}-text`}
                className={selectCls}
                value={current[field]}
                maxLength={120}
                required={required}
                disabled={disabled}
                onChange={(event) => update({ [field]: event.target.value } as Partial<AlamatLengkapValue>)}
              />
            </div>
          ))}
          <div>
            <label htmlFor="alamat-postal-text" className={labelCls}>Kode pos</label>
            <input
              id="alamat-postal-text"
              className={selectCls}
              value={current.postalCode}
              maxLength={10}
              inputMode="numeric"
              disabled={disabled}
              onChange={(event) => update({ postalCode: event.target.value })}
            />
          </div>
        </div>
        <div className="mt-2.5">
          <label htmlFor="alamat-detail-text" className={labelCls}>
            Detail alamat (jalan, nomor rumah, dusun / RT / RW)
            {required ? <span className="text-[var(--sb-danger)]"> *</span> : null}
          </label>
          <textarea
            id="alamat-detail-text"
            rows={detailRows}
            className="w-full resize-y rounded-lg border border-line bg-white px-2.5 py-2 text-[12px] text-ink outline-none transition focus:border-primary-500"
            value={current.detail}
            maxLength={250}
            required={required}
            disabled={disabled}
            onChange={(event) => update({ detail: event.target.value })}
          />
        </div>
      </div>
    );
  }

  return (
    <div>
      {hidden}
      <div className="mb-1.5">
        <div className="text-[11.5px] font-semibold text-ink2">{label}</div>
        <p className="text-[10.5px] text-muted">Pilih wilayah bertingkat seperti alamat pengiriman, lalu isi detail jalan.</p>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <LevelSelect
          label="Provinsi"
          id="alamat-provinsi"
          value={codes.province}
          options={provinces}
          loading={false}
          disabled={disabled}
          required={required}
          placeholder="Pilih provinsi"
          onChange={(option) => {
            setCodes({ province: option?.code ?? "", regency: "", district: "", village: "" });
            setRegencies([]);
            setDistricts([]);
            setVillages([]);
            update({
              province: option?.name ?? "",
              regency: "",
              district: "",
              village: "",
              postalCode: "",
            });
          }}
        />
        <LevelSelect
          label="Kabupaten / Kota"
          id="alamat-kabupaten"
          value={codes.regency}
          options={regencies}
          loading={loadingLevel === "regencies"}
          disabled={disabled || !codes.province}
          required={required}
          placeholder="Pilih kabupaten / kota"
          onChange={(option) => {
            setCodes((prev) => ({ ...prev, regency: option?.code ?? "", district: "", village: "" }));
            setDistricts([]);
            setVillages([]);
            update({ regency: option?.name ?? "", district: "", village: "", postalCode: "" });
          }}
        />
        <LevelSelect
          label="Kecamatan"
          id="alamat-kecamatan"
          value={codes.district}
          options={districts}
          loading={loadingLevel === "districts"}
          disabled={disabled || !codes.regency}
          required={required}
          placeholder="Pilih kecamatan"
          onChange={(option) => {
            setCodes((prev) => ({ ...prev, district: option?.code ?? "", village: "" }));
            setVillages([]);
            update({ district: option?.name ?? "", village: "", postalCode: "" });
          }}
        />
        <LevelSelect
          label="Desa / Kelurahan"
          id="alamat-desa"
          value={codes.village}
          options={villages}
          loading={loadingLevel === "villages"}
          disabled={disabled || !codes.district}
          required={required}
          placeholder="Pilih desa / kelurahan"
          onChange={(option) => {
            setCodes((prev) => ({ ...prev, village: option?.code ?? "" }));
            update({
              village: option?.name ?? "",
              postalCode: option?.postalCode || current.postalCode,
            });
          }}
        />
        <div>
          <label htmlFor="alamat-kodepos" className={labelCls}>Kode pos</label>
          <input
            id="alamat-kodepos"
            className={selectCls}
            value={current.postalCode}
            maxLength={10}
            inputMode="numeric"
            disabled={disabled}
            placeholder="Terisi otomatis dari desa"
            onChange={(event) => update({ postalCode: event.target.value })}
          />
        </div>
      </div>
      <div className="mt-2.5">
        <label htmlFor="alamat-detail" className={labelCls}>
          Detail alamat (jalan, nomor rumah, dusun / RT / RW)
          {required ? <span className="text-[var(--sb-danger)]"> *</span> : null}
        </label>
        <textarea
          id="alamat-detail"
          rows={detailRows}
          className="w-full resize-y rounded-lg border border-line bg-white px-2.5 py-2 text-[12px] text-ink outline-none transition focus:border-primary-500"
          value={current.detail}
          maxLength={250}
          required={required}
          disabled={disabled}
          onChange={(event) => update({ detail: event.target.value })}
        />
      </div>
    </div>
  );
}
