"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useLang } from "@/lib/i18n";

type L = { en: string; hi: string };
type Scheme = { id: string; name: L; benefit: L; who: L; documents: L[]; how: L; link: string | null; apply_by: string | null };
type Data = { reviewed: boolean; schemes: Scheme[] };

export default function SchemesPage() {
  const { t, lang } = useLang();
  const { status } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (status === "out") router.replace("/login");
  }, [status, router]);

  useEffect(() => {
    if (status !== "in") return;
    api<Data>("/schemes").then(setData).catch((e) => setError(t(`err_${e instanceof ApiError ? e.code : "unknown"}`)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const pick = (x: L) => (lang === "hi" ? x.hi : x.en);

  if (status !== "in") {
    return (
      <>
        <Header />
        <main className="page"><p className="muted center">{t("loading")}</p></main>
      </>
    );
  }

  return (
    <>
      <Header />
      <main className="page">
        <section className="hero">
          <p className="eyebrow">{t("featureSchemes")}</p>
          <h1>{t("schemesTitle")}</h1>
          <p>{t("schemesIntro")}</p>
        </section>

        {error && <p className="error">{error}</p>}
        {!data && !error && <p className="muted center">{t("loading")}</p>}

        {data && (
          <section className="col gap">
            {data.schemes.map((s) => (
              <article key={s.id} className="card col">
                <strong className="crop-name">{pick(s.name)}</strong>
                <p>{pick(s.benefit)}</p>
                <details>
                  <summary>{t("schemeDetails")}</summary>
                  <div className="col gap">
                    <div><strong>{t("schemeWho")}</strong><p className="muted">{pick(s.who)}</p></div>
                    <div>
                      <strong>{t("schemeDocs")}</strong>
                      <ul className="steps-list">{s.documents.map((d, i) => <li key={i}>{pick(d)}</li>)}</ul>
                    </div>
                    <div><strong>{t("schemeHow")}</strong><p className="muted">{pick(s.how)}</p></div>
                    <p className="muted small">{s.apply_by ? `${t("schemeLastDate")}: ${s.apply_by}` : t("schemeNoDate")}</p>
                  </div>
                </details>
                {s.link && (
                  <a className="btn ghost" href={s.link} target="_blank" rel="noopener noreferrer">{t("schemeOfficial")}</a>
                )}
              </article>
            ))}
            {!data.reviewed && <p className="notice">{t("schemesUnreviewed")}</p>}
            <p className="notice">{t("schemesNote")}</p>
          </section>
        )}
      </main>
    </>
  );
}
