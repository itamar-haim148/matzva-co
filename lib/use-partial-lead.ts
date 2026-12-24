"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { validContact } from "./partial-shared";
import { clientClosed } from "./shabbat";

const ID_KEY = "partial-lead-id";
const SKIP = new Set(["name", "phone", "company", "source_path", "cf-turnstile-response"]);
let fallbackId = "";

/** One id per tab session, so every form and page updates the same partial lead. */
function partialId(): string {
  try {
    const saved = sessionStorage.getItem(ID_KEY);
    if (saved) return saved;
  } catch {
    /* storage unavailable */
  }
  const id = fallbackId || crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  fallbackId = id;
  try {
    sessionStorage.setItem(ID_KEY, id);
  } catch {
    /* storage unavailable */
  }
  return id;
}

/**
 * Saves name + phone (and whatever else is filled) while the visitor types. Silent: never blocks, never shows errors.
 * `update` takes the full current form; `stop` before submitting, `resume` if it failed, `done` on success.
 */
export function usePartialLead() {
  const latest = useRef<Record<string, string>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastBody = useRef("");
  const lastContact = useRef("");
  const stopped = useRef(false);

  const send = useCallback((beacon: boolean) => {
    clearTimeout(timer.current);
    const v = latest.current;
    if (stopped.current || !validContact(v.name ?? "", v.phone ?? "") || clientClosed()) return;
    const fields = Object.fromEntries(
      Object.entries(v)
        .filter(([k]) => !SKIP.has(k))
        .map(([k, x]) => [k, x.slice(0, 2000)])
        .filter(([k]) => !k.startsWith("$")),
    );
    const body = JSON.stringify({ id: partialId(), name: v.name, phone: v.phone, fields, page: location.pathname, company: v.company ?? "" });
    if (body === lastBody.current) return;
    lastBody.current = body;
    lastContact.current = `${v.name}|${v.phone}`;
    try {
      if (beacon && navigator.sendBeacon("/api/lead/partial", new Blob([body], { type: "application/json" }))) return;
      void fetch("/api/lead/partial", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
    } catch {
      /* never surface to the visitor */
    }
  }, []);

  useEffect(() => {
    const onHide = () => send(true);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      send(false); // client-side navigation away from the form
    };
  }, [send]);

  return useMemo(
    () => ({
      update(form: HTMLFormElement) {
        const values: Record<string, string> = {};
        new FormData(form).forEach((x, k) => {
          values[k] = values[k] ? `${values[k]}, ${x}` : String(x);
        });
        latest.current = values;
        clearTimeout(timer.current);
        if (!validContact(values.name ?? "", values.phone ?? "")) return;
        const contactChanged = `${values.name}|${values.phone}` !== lastContact.current;
        timer.current = setTimeout(() => send(false), contactChanged ? 1500 : 3000);
      },
      pid: partialId,
      stop() {
        stopped.current = true;
        clearTimeout(timer.current);
      },
      resume() {
        stopped.current = false;
      },
      done() {
        fallbackId = "";
        try {
          sessionStorage.removeItem(ID_KEY);
        } catch {
          /* storage unavailable */
        }
      },
    }),
    [send],
  );
}
