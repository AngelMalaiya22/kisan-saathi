"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Header from "@/components/Header";
import { api, ApiError, getToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLang } from "@/lib/i18n";

type Crop = { id: number; en: string; hi: string };
type Rating = "low" | "medium" | "high";
type Nutrient = {
  key: "n" | "p" | "k"; soil_value: number; rating: Rating; low_below: number; high_above: number;
  crop_usual: number; crop_max: number; factor: number; capped: boolean; per_ha: number; per_acre: number;
};
type Product = { key: "urea" | "dap" | "mop"; per_ha: number; per_acre: number; farm: number };
type Advice = {
  report_id: string; crop: Crop; acres: number; nutrients: Nutrient[]; products: Product[];
  organic: { value: number; rating: Rating; fym_per_ha: number; fym_per_acre: number; low_below: number } | null;
  ph: { value: number; low: number; high: number; status: "ok" | "acidic" | "alkaline" };
  split_parts: 2 | 3;
};
type SoilRow = { ph: number; nitrogen: number; phosphorus: number; potassium: number; organic_carbon: number | null } | null;

const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const fmt = (tpl: string, vars: Record<string, string | number>) => tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
const ratingClass = (r: Rating) => (r === "low" ? "down" : r === "high" ? "ok" : "warnp");

export default function FertilizerPage() {
  const { t, lang } = useLang();
  const { status, farmer } = useAuth();
  const router = useRouter();
  const resultRef = useRef<HTMLDivElement>(null);

  const [crops, setCrops] = useState<Crop[]>([]);
  const [cropId, setCropId] = useState("");
  const [ph, setPh] = useState("");
  const [n, setN] = useState("");
  const [p, setP] = useState("");
  const [k, setK] = useState("");
  const [oc, setOc] = useState("");
  const [acres, setAcres] = useState("");
  const [saveSoil, setSaveSoil] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [advice, setAdvice] = useState<Advice | null>(null);

  useEffect(() => {
    if (status === "out") router.replace("/login");
  }, [status, router]);

  useEffect(() => {
    if (status !== "in") return;
    const token = getToken();
    (async () => {
      const [c, s] = await Promise.allSettled([api<Crop[]>("/fertilizer/crops"), api<SoilRow>("/me/soil", { token })]);
      if (c.status === "fulfilled") {
        setCrops(c.value);
        const fromUrl = new URLSearchParams(window.location.search).get("crop");
        if (fromUrl && c.value.some((x) => String(x.id) === fromUrl)) setCropId(fromUrl);
      } else {
        setError(t(`err_${c.reason instanceof ApiError ? c.reason.code : "unknown"}`));
      }
      if (s.status === "fulfilled" && s.value) {
        setPh(String(s.value.ph));
        setN(String(s.value.nitrogen));
        setP(String(s.value.phosphorus));
        setK(String(s.value.potassium));
        if (s.value.organic_carbon != null) setOc(String(s.value.organic_carbon));
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  useEffect(() => {
    if (farmer && acres === "") setAcres(String(farmer.acres));
  }, [farmer, acres]);

  const valid = !!cropId && num(ph) >= 3 && num(ph) <= 10 && num(n) >= 0 && num(p) >= 0 && num(k) >= 0 && num(acres) > 0 && (oc.trim() === "" || num(oc) >= 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api<Advice>("/fertilizer/advice", {
        token: getToken(),
        body: {
          crop_id: Number(cropId), ph: num(ph), n: num(n), p: num(p), k: num(k),
          oc: oc.trim() === "" ? null : num(oc), acres: num(acres), save_soil: saveSoil,
        },
      });
      setAdvice(r);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err) {
      setError(t(`err_${err instanceof ApiError ? err.code : "unknown"}`));
    } finally {
      setBusy(false);
    }
  }

  if (status !== "in") {
    return (
      <>
        <Header />
        <main className="page"><p className="muted center">{t("loading")}</p></main>
      </>
    );
  }

  const cropName = (c: Crop) => (lang === "hi" ? c.hi : c.en);

  function why(nu: Nutrient, crop: Crop) {
    const vars = {
      nutrient: t(`f_${nu.key}`), soil: nu.soil_value, low: nu.low_below, high: nu.high_above,
      crop: cropName(crop), usual: nu.crop_usual, max: nu.crop_max, dose: nu.per_ha,
    };
    const key = nu.rating === "low" ? (nu.capped ? "why_low_capped" : "why_low") : nu.rating === "high" ? "why_high" : "why_medium";
    return fmt(t(key), vars);
  }

  return (
    <>
      <Header />
      <main className="page">
        <section className="hero">
          <p className="eyebrow">{t("featureFert")}</p>
          <h1>{t("fertTitle")}</h1>
          <p>{t("fertIntro")}</p>
        </section>

        <form className="card col" onSubmit={submit}>
          <label className="field">
            <span>{t("pickCrop")}</span>
            <select value={cropId} onChange={(e) => setCropId(e.target.value)}>
              <option value="">{t("chooseCrop")}</option>
              {crops.map((c) => <option key={c.id} value={c.id}>{cropName(c)}</option>)}
            </select>
          </label>

          <h2>{t("soilValues")}</h2>
          <p className="muted small">{t("soilValuesHint")}</p>
          <div className="two">
            <label className="field"><span>{t("phLabel")}</span><input inputMode="decimal" value={ph} onChange={(e) => setPh(e.target.value.replace(/[^\d.]/g, ""))} /></label>
            <label className="field"><span>{t("nLabel")}</span><input inputMode="decimal" value={n} onChange={(e) => setN(e.target.value.replace(/[^\d.]/g, ""))} /></label>
            <label className="field"><span>{t("pLabel")}</span><input inputMode="decimal" value={p} onChange={(e) => setP(e.target.value.replace(/[^\d.]/g, ""))} /></label>
            <label className="field"><span>{t("kLabel")}</span><input inputMode="decimal" value={k} onChange={(e) => setK(e.target.value.replace(/[^\d.]/g, ""))} /></label>
            <label className="field"><span>{t("ocLabel")}</span><input inputMode="decimal" value={oc} onChange={(e) => setOc(e.target.value.replace(/[^\d.]/g, ""))} /></label>
            <label className="field"><span>{t("acresFor")}</span><input inputMode="decimal" value={acres} onChange={(e) => setAcres(e.target.value.replace(/[^\d.]/g, ""))} /></label>
          </div>
          <label className="check">
            <input type="checkbox" checked={saveSoil} onChange={(e) => setSaveSoil(e.target.checked)} />
            <span>{t("saveSoil")}</span>
          </label>

          {error && <p className="error">{error}</p>}
          <button className="btn" disabled={busy || !valid}>{busy ? t("pleaseWait") : t("getPlan")}</button>
          {busy && <p className="muted small">{t("wakingServer")}</p>}
        </form>

        {advice && (
          <section ref={resultRef} className="col gap">
            <h2>{fmt(t("planFor"), { crop: cropName(advice.crop) })}</h2>

            {advice.nutrients.map((nu) => (
              <article key={nu.key} className="card col">
                <div className="doc-head">
                  <strong>{t(`f_${nu.key}`)}</strong>
                  <span className={`pill ${ratingClass(nu.rating)}`}>{t(`rating_${nu.rating}`)}</span>
                </div>
                <p className="dose">{nu.per_ha} <small>kg/ha</small> <span className="muted small">({nu.per_acre} {t("kgPerAcre")})</span></p>
                <p className="muted small">{why(nu, advice.crop)}</p>
              </article>
            ))}

            <article className="card col">
              <strong>{t("whatToBuy")}</strong>
              <ul className="buy">
                {advice.products.filter((x) => x.per_ha > 0).map((x) => (
                  <li key={x.key}>
                    <span className="buy-name">{t(`prod_${x.key}`)}</span>
                    <span>
                      <strong>{x.per_acre} kg</strong> {t("perAcre")}
                      <br />
                      <span className="muted small">{fmt(t("forFarm"), { kg: x.farm, acres: advice.acres })}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="muted small">{t("noteDap")}</p>
              <p className="muted small">{t(advice.split_parts === 2 ? "split2" : "split3")}</p>
            </article>

            {advice.organic && (
              <article className="card col">
                <div className="doc-head">
                  <strong>{t("ocTitle")}</strong>
                  <span className={`pill ${advice.organic.rating === "low" ? "down" : advice.organic.rating === "high" ? "ok" : "warnp"}`}>{t(`rating_${advice.organic.rating}`)}</span>
                </div>
                <p className="muted small">
                  {fmt(t(`oc_${advice.organic.rating}`), { value: advice.organic.value, low: advice.organic.low_below, fym: advice.organic.fym_per_ha, fym_acre: advice.organic.fym_per_acre })}
                </p>
              </article>
            )}

            <article className="card col">
              <div className="doc-head">
                <strong>{t("phTitle")}</strong>
                <span className={`pill ${advice.ph.status === "ok" ? "ok" : "warnp"}`}>{t(`ph_${advice.ph.status}_tag`)}</span>
              </div>
              <p className="muted small">
                {fmt(t(`ph_${advice.ph.status}`), { ph: advice.ph.value, low: advice.ph.low, high: advice.ph.high, crop: cropName(advice.crop) })}
              </p>
            </article>

            <p className="notice">{t("fertNote")}</p>
          </section>
        )}
      </main>
    </>
  );
}
