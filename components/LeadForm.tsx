"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { submitLead, type LeadState } from "@/app/actions";
import { site } from "@/site.config";
import styles from "./LeadForm.module.css";
import { HeterIskaLine } from "./HeterIska";
import { SHABBAT_CLOSED_MSG_HE, clientClosed } from "@/lib/shabbat";
import { usePartialLead } from "@/lib/use-partial-lead";

const initial: LeadState = { ok: false, message: "" };

export default function LeadForm({ heading }: { heading?: string }) {
  const [state, formAction, pending] = useActionState(submitLead, initial);
  const pathname = usePathname();
  // Unique per instance: the form can render more than once on a page (ids must not repeat).
  const uid = useId();
  const siteKey = site.turnstileSiteKey;
  const [closedMsg, setClosedMsg] = useState("");
  const partial = usePartialLead();
  useEffect(() => {
    if (state.ok) partial.done();
    else if (state.message) partial.resume();
  }, [state, partial]);
  // Shabbat / Yom Tov: the client gate hides the form; never submit while closed.
  const guardedAction = (fd: FormData) => {
    if (clientClosed()) {
      setClosedMsg(SHABBAT_CLOSED_MSG_HE);
      return;
    }
    setClosedMsg("");
    fd.set("pid", partial.pid());
    partial.stop();
    formAction(fd);
  };

  if (state.ok) {
    return (
      <div className={styles.card} role="status" aria-live="polite">
        <h2 className={styles.title}>{heading ?? "השארת פרטים"}</h2>
        <p className={styles.success}>{state.message}</p>
        <HeterIskaLine />
      </div>
    );
  }

  return (
    <div className={styles.card} data-lead-cta>
      {siteKey && (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js"
          strategy="afterInteractive"
        />
      )}
      <h2 className={styles.title}>{heading ?? "השאירו פרטים ונחזור אליכם"}</h2>
      <p className={styles.sub}>ליווי אישי, ללא התחייבות.</p>

      <form className={styles.form} action={guardedAction} noValidate onChange={(e) => partial.update(e.currentTarget)}>
        <input type="hidden" name="source_path" value={pathname ?? ""} />
        {/* honeypot */}
        <input
          type="text"
          name="company"
          tabIndex={-1}
          autoComplete="off"
          className={styles.hp}
          aria-hidden="true"
        />

        <div className={styles.field}>
          <label htmlFor={`${uid}-lf-name`}>שם מלא</label>
          <input
            id={`${uid}-lf-name`}
            name="name"
            type="text"
            autoComplete="name"
            required
            aria-invalid={!!state.errors?.name}
            aria-describedby={state.errors?.name ? `${uid}-err-name` : undefined}
          />
          {state.errors?.name && (
            <span id={`${uid}-err-name`} className={styles.err}>
              {state.errors.name}
            </span>
          )}
        </div>

        <div className={styles.field}>
          <label htmlFor={`${uid}-lf-phone`}>טלפון</label>
          <input
            id={`${uid}-lf-phone`}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            aria-invalid={!!state.errors?.phone}
            aria-describedby={state.errors?.phone ? `${uid}-err-phone` : undefined}
          />
          {state.errors?.phone && (
            <span id={`${uid}-err-phone`} className={styles.err}>
              {state.errors.phone}
            </span>
          )}
        </div>
        <p className={styles.sub}>הפרטים נשמרים עם הקלדתם כדי שנוכל לחזור אליכם.</p>

        <div className={styles.field}>
          <label htmlFor={`${uid}-lf-address`}>יישוב / כתובת</label>
          <input
            id={`${uid}-lf-address`}
            name="address"
            type="text"
            autoComplete="address-level2"
            required
            aria-invalid={!!state.errors?.address}
            aria-describedby={state.errors?.address ? `${uid}-err-address` : undefined}
          />
          {state.errors?.address && (
            <span id={`${uid}-err-address`} className={styles.err}>
              {state.errors.address}
            </span>
          )}
        </div>

        <div className={styles.field}>
          <label htmlFor={`${uid}-lf-notes`}>
            פרטים נוספים / בית עלמין / הערות (אופציונלי)
          </label>
          <textarea id={`${uid}-lf-notes`} name="notes" rows={3} />
        </div>

        {siteKey && (
          <div
            className="cf-turnstile"
            data-sitekey={siteKey}
            data-theme="light"
            data-language="he"
          />
        )}

        {closedMsg && (
          <p className={styles.formErr} role="alert">
            {closedMsg}
          </p>
        )}
        {state.message && !state.ok && (
          <p className={styles.formErr} role="alert">
            {state.message}
          </p>
        )}

        <button type="submit" className={styles.submit} disabled={pending}>
          {pending ? "שולח..." : "שליחה"}
        </button>
        <HeterIskaLine />
      </form>
    </div>
  );
}
