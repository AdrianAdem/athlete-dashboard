import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AuthShell } from "./auth-shell";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { IS_DEMO } from "@/lib/demo-client";
import { hasConsent, saveConsent } from "@/lib/consent";
import { useAuth } from "@/lib/auth";

type State = "checking" | "needed" | "ok" | "error";

// Sits behind the login for every sign-in path (email, Google, Apple, existing
// accounts): health data is special-category data, and the consent has to be
// given and provable per user, not just ticked on one signup form.
export function ConsentGate({ children }: { children: ReactNode }) {
  const { signOut } = useAuth();
  const [state, setState] = useState<State>(IS_DEMO ? "ok" : "checking");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (IS_DEMO || attempt < 0) return;
    let cancelled = false;
    hasConsent("health_data")
      .then((ok) => !cancelled && setState(ok ? "ok" : "needed"))
      .catch((err) => {
        console.error("Consent check failed:", err);
        if (!cancelled) setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      await saveConsent("health_data");
      setState("ok");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (state === "ok") return <>{children}</>;
  if (state === "checking") {
    return (
      <div className="flex min-h-screen items-center justify-center text-neutral-500">Laden...</div>
    );
  }
  if (state === "error") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm text-red-400">Einwilligung konnte nicht geprüft werden.</p>
        <Button
          onClick={() => {
            setState("checking");
            setAttempt((n) => n + 1);
          }}
        >
          Erneut versuchen
        </Button>
        <button onClick={() => void signOut()} className="text-xs text-neutral-500">
          Abmelden
        </button>
      </div>
    );
  }

  return (
    <AuthShell>
      <div className="mt-[19vh] mb-6">
        <p className="mb-2 text-[13px] font-semibold tracking-[0.08em] text-[var(--mute)] uppercase">
          Einwilligung
        </p>
        <h1 className="text-[40px] leading-[0.95] font-black tracking-[-0.03em] [font-stretch:125%]">
          Deine
          <br />
          Daten
        </h1>
      </div>
      <div className="panel space-y-4">
        <p className="text-[15px] leading-relaxed text-white/85">
          Die App speichert Gesundheitsdaten (Training, Ernährung, Körperwerte, Aktivitäten) in
          deinem Konto. Dafür brauche ich deine ausdrückliche Einwilligung. Du kannst sie jederzeit
          widerrufen, indem du dein Konto in den Einstellungen löschst.
        </p>
        <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-snug text-white/75">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="glass-check mt-px"
          />
          <span>
            Ich habe die{" "}
            <Link to="/datenschutz" target="_blank" className="font-semibold text-white underline">
              Datenschutzerklärung
            </Link>{" "}
            und den{" "}
            <Link
              to="/gesundheitshinweis"
              target="_blank"
              className="font-semibold text-white underline"
            >
              Gesundheitshinweis
            </Link>{" "}
            gelesen und willige in die Speicherung und Verarbeitung meiner Gesundheitsdaten ein.
          </span>
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-[13px] font-semibold text-red-300">
          {error}
        </p>
      )}
      <div className="mt-auto space-y-2 pt-6">
        <Button
          size="lg"
          className="w-full"
          disabled={!agreed || busy}
          onClick={() => void accept()}
        >
          {busy ? "Bitte warten..." : "Einwilligen und weiter"}
        </Button>
        <Button
          variant="ghost"
          className="w-full text-[var(--mute)]"
          onClick={() => void signOut()}
        >
          Abmelden
        </Button>
      </div>
    </AuthShell>
  );
}
