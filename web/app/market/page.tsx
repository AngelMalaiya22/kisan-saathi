"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import { api, ApiError, getToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLang } from "@/lib/i18n";
import { STATES } from "@/lib/states";

type Crop = { id: number; en: string; hi: string };
type Row = { market: string; district: string; variety: string; date: string; min: number | null; max: number | null; modal: number; near: boolean };
type Res = {
  source: string; fallback: boolean; state: string; district: string | null; rows: Row[];
  summary: { avg: number; low: number; high: number; best_market: string; best_district: string; count: number } | null;
};

const rs = (n: number | null) => (n == null ? "-" : `₹${n.toLocaleString("en-IN")}`);

export default function MarketPage() {
  const { t, lang } = useLang();
  const { status, farmer } = useAuth();
  const router = useRouter();

  const [crops, setCrops] = useState<Crop[]>([]);
  const [cropId, setCropId] = useState("");
  const [state, setState] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<Res | null>(null);

  useEffect(() => {
    if (status === "out") router.replace("/login");
  }, [status, router]);

  useEffect(() => {
    if (status !== "in") return;
    api<Crop[]>("/market/crops").then(setCrops).catch((e) => setError(t(`err_${e instanceof ApiError ? e.code : "unknown"}`)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  async function load(id: string, st: string) {
    if (!id) return;
    setError("");
    setBusy(true);
    try {
      const q = new URLSearchParams({ crop_id: id });
      if (st) q.set("state", st);
      setData(await api<Res>(`/market/prices?${q.toString()}`, { token: getToken() }));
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

  const sample = data && (data.fallback || data.source === "mock");

  return (
    <>
      <Header />
      <main className="page">
        <section className="hero">
          <p className="eyebrow">{t("featureMarket")}</p>
          <h1>{t("marketTitle")}</h1>
          <p>{t("marketIntro")}</p>
        </section>

        <div className="card col">
          <label className="field">
            <span>{t("marketCrop")}</span>
            <select value={cropId} onChange={(e) => { setCropId(e.target.value); load(e.target.value, state); }}>
              <option value="">{t("chooseCrop")}</option>
              {crops.map((c) => <option key={c.id} value={c.id}>{lang === "hi" ? c.hi : c.en}</option>)}
            </select>
          </label>
          <label className="field">
            <span>{t("marketState")}</span>
            <select value={state} onChange={(e) => { setState(e.target.value); load(cropId, e.target.value); }}>
              <option value="">{t("marketMyState")} ({farmer?.state})</option>
              {STATES.map((s) => <option key={s.en} value={s.en}>{lang === "hi" ? s.hi : s.en}</option>)}
            </select>
          </label>
          {error && <p className="error">{error}</p>}
          {busy && <p className="muted small">{t("pleaseWait")} {t("wakingServer")}</p>}
        </div>

        {data && !busy && (
          <section className="col gap">
            <div className="doc-head">
              <strong>{data.state}{data.district ? ` · ${data.district}` : ""}</strong>
              <span className={`pill ${sample ? "warnp" : "ok"}`}>{sample ? t("priceSample") : t("priceLive")}</span>
            </div>

            {data.summary ? (
              <article className="card col">
                <dl className="facts">
                  <dt>{t("priceAvg")}</dt><dd>{rs(data.summary.avg)} / {t("quintal")}</dd>
                  <dt>{t("priceRange")}</dt><dd>{rs(data.summary.low)} – {rs(data.summary.high)}</dd>
                  <dt>{t("priceBest")}</dt><dd>{data.summary.best_market}{data.summary.best_district ? `, ${data.summary.best_district}` : ""}</dd>
                </dl>
              </article>
            ) : (
              <p className="notice">{t("priceNone")}</p>
            )}

            {data.rows.map((r, i) => (
              <article key={i} className="card col">
                <div className="doc-head">
                  <div>
                    <strong className="crop-name">{r.market}</strong>
                    <p className="muted small">{r.district}{r.variety ? ` · ${r.variety}` : ""}{r.date ? ` · ${r.date}` : ""}</p>
                  </div>
                  {r.near && <span className="pill ok">{t("priceNear")}</span>}
                </div>
                <dl className="facts">
                  <dt>{t("priceModal")}</dt><dd>{rs(r.modal)} / {t("quintal")}</dd>
                  <dt>{t("priceMinMax")}</dt><dd>{rs(r.min)} – {rs(r.max)}</dd>
                </dl>
              </article>
            ))}

            {sample && <p className="notice">{t("priceSampleNote")}</p>}
            <p className="notice">{t("priceNote")}</p>
          </section>
        )}
      </main>
    </>
  );
}
