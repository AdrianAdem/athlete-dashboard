import { supabase } from "./supabase";
import { uid } from "./auth";

const FUNCTION_URL = `${import.meta.env.VITE_SUPABASE_URL ?? "https://demo.invalid"}/functions/v1/calendar-feed`;

export function feedLinks(token: string) {
  const https = `${FUNCTION_URL}?token=${token}`;
  const webcal = https.replace(/^https?:/, "webcal:");
  return {
    https,
    apple: webcal,
    google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`,
  };
}

/** The user's subscription token, or null when no link exists. */
export async function getFeedToken(): Promise<string | null> {
  const { data, error } = await supabase
    .from("calendar_feeds")
    .select("token")
    .eq("user_id", uid())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.token as string | undefined) ?? null;
}

export async function createFeedToken(): Promise<string> {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const { error } = await supabase.from("calendar_feeds").insert({ user_id: uid(), token });
  if (error) throw new Error(error.message);
  return token;
}

export async function deleteFeedToken(): Promise<void> {
  const { error } = await supabase.from("calendar_feeds").delete().eq("user_id", uid());
  if (error) throw new Error(error.message);
}
