import { supabase } from "./supabase";
import { uid } from "./auth";
import { deleteFeedToken } from "./calendar-feed";

// Bump a version when its consent text changes materially; everyone is asked again.
export const CONSENTS = {
  health_data: "2026-12",
  ai_processing: "2026-12",
} as const;
/** Fired after the health consent was withdrawn, so the gate can lock the app. */
export const HEALTH_CONSENT_WITHDRAWN = "health-consent-withdrawn";
export type ConsentKind = keyof typeof CONSENTS;

/** True when this user has accepted the current version of this consent. */
export async function hasConsent(kind: ConsentKind): Promise<boolean> {
  const { data, error } = await supabase
    .from("user_consents")
    .select("version")
    .eq("user_id", uid())
    .eq("kind", kind)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.version === CONSENTS[kind];
}

// accepted_at is stamped by the database (trigger), never by the client.
export async function saveConsent(kind: ConsentKind): Promise<void> {
  const { error } = await supabase
    .from("user_consents")
    .upsert({ user_id: uid(), kind, version: CONSENTS[kind] }, { onConflict: "user_id,kind" });
  if (error) throw new Error(error.message);
}

export async function withdrawConsent(kind: ConsentKind): Promise<void> {
  // The calendar link shares training data: revoke it with the consent, so that
  // consenting again later does not silently revive it.
  if (kind === "health_data") await deleteFeedToken();
  const { error } = await supabase
    .from("user_consents")
    .delete()
    .eq("user_id", uid())
    .eq("kind", kind);
  if (error) throw new Error(error.message);
  if (kind === "health_data") window.dispatchEvent(new Event(HEALTH_CONSENT_WITHDRAWN));
}
