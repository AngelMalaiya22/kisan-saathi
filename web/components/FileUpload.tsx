"use client";

import { useRef, useState } from "react";
import { api, ApiError, getToken } from "@/lib/api";
import { useAuth, type Doc, type Farmer } from "@/lib/auth";
import { useLang } from "@/lib/i18n";

type Props = { kind: "soil_health_card" | "crop_insurance"; current: Doc; label: string; required?: boolean };

export default function FileUpload({ kind, current, label, required }: Props) {
  const { t } = useLang();
  const { setFarmer } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      let upload: File = file;
      // Shrink big photos so they upload fast on a weak network
      if (file.type.startsWith("image/") && file.size > 800 * 1024) {
        const { default: compress } = await import("browser-image-compression");
        const small = await compress(file, { maxSizeMB: 1, maxWidthOrHeight: 1600, useWebWorker: true });
        upload = new File([small], file.name, { type: small.type || file.type });
      }
      if (upload.size > 5 * 1024 * 1024) throw new ApiError(413, "file_too_big");

      const form = new FormData();
      form.append("kind", kind);
      form.append("file", upload);
      const me = await api<Farmer>("/me/documents", { form, token: getToken() });
      setFarmer(me);
    } catch (e) {
      setError(t(`err_${e instanceof ApiError ? e.code : "unknown"}`));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function view() {
    try {
      const r = await api<{ url: string }>(`/me/documents/${kind}/link`, { token: getToken() });
      window.open(r.url, "_blank", "noopener");
    } catch (e) {
      setError(t(`err_${e instanceof ApiError ? e.code : "unknown"}`));
    }
  }

  return (
    <div className="doc">
      <div className="doc-head">
        <strong>{label}</strong>
        <span className={`pill ${current ? "ok" : required ? "down" : ""}`}>
          {current ? t("uploaded") : required ? t("required") : t("optional")}
        </span>
      </div>
      {current && <p className="muted small">{current.file_name}</p>}
      <div className="row">
        <button type="button" className="btn ghost" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? t("uploading") : current ? t("replace") : t("chooseFile")}
        </button>
        {current && (
          <button type="button" className="btn ghost" onClick={view}>
            {t("viewDoc")}
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <p className="muted small">{t("fileHint")}</p>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
