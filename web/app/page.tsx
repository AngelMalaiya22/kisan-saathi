"use client";

import { useEffect, useState } from "react";
import Header from "@/components/Header";
import { useLang } from "@/lib/i18n";

type Status = "checking" | "ok" | "down";

export default function Home() {
  const { t } = useLang();
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    fetch(`${api}/health`)
      .then((r) => (r.ok ? setStatus("ok") : setStatus("down")))
      .catch(() => setStatus("down"));
  }, []);

  const label = status === "ok" ? t("apiOk") : status === "down" ? t("apiDown") : t("apiChecking");

  return (
    <>
      <Header />
      <main className="page">
        <section className="hero">
          <p className="eyebrow">{t("tagline")}</p>
          <h1>{t("stage0Title")}</h1>
          <p>{t("stage0Body")}</p>
        </section>

        <section className="card">
          <span className="cap">{t("apiStatus")}</span>
          <span className={`pill ${status}`}>{label}</span>
        </section>
      </main>
    </>
  );
}
