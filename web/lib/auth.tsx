"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, getDeviceId, getToken, setToken } from "@/lib/api";

export type Doc = { id: string; file_name: string; mime: string; size_bytes: number; uploaded_at: string } | null;

export type Farmer = {
  id: string;
  farmer_code: string;
  name: string;
  age: number;
  phone: string;
  state: string;
  district: string;
  acres: number;
  lat: number;
  lng: number;
  location_source: "default" | "gps" | "manual";
  language: "en" | "hi";
  soil_health_card: Doc;
  crop_insurance: Doc;
  profile_complete: boolean;
};

type Status = "loading" | "out" | "in";

type Ctx = {
  status: Status;
  farmer: Farmer | null;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  setFarmer: (f: Farmer) => void;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [farmer, setFarmer] = useState<Farmer | null>(null);

  const refresh = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setFarmer(null);
      setStatus("out");
      return;
    }
    try {
      const me = await api<Farmer>("/me", { token });
      setFarmer(me);
      setStatus("in");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setToken(null);
        setFarmer(null);
        setStatus("out");
      } else {
        setStatus((s) => (s === "loading" ? "out" : s));
      }
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signIn = useCallback(
    async (token: string) => {
      setToken(token);
      await refresh();
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    const token = getToken();
    try {
      if (token) await api("/auth/logout", { token, body: { device_id: getDeviceId() } });
    } catch {}
    setToken(null);
    setFarmer(null);
    setStatus("out");
  }, []);

  return <AuthContext.Provider value={{ status, farmer, signIn, signOut, refresh, setFarmer }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
