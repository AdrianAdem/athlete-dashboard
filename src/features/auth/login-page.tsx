import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, MailCheck } from "lucide-react";
import { isNative } from "@/lib/platform";
import { LegalLinks } from "@/features/legal/legal-layout";
import type { FormEvent } from "react";
import { useAuth } from "@/lib/auth";
import type { OAuthProvider } from "@/lib/auth";
import type { ReactNode } from "react";
import { GlassButton } from "@/components/glass/glass-button";
import { TrackMark, AppleLogo, GoogleLogo } from "./brand-marks";

type Mode = "signin" | "signup" | "reset";

const TITLES: Record<Mode, string> = {
  signin: "Anmelden",
  signup: "Konto erstellen",
  reset: "Passwort zurücksetzen",
};

// Two lines in the dashboard greeting style.
const HEADLINES: Record<Mode, [string, string]> = {
  signin: ["Willkommen", "zurück"],
  signup: ["Konto", "erstellen"],
  reset: ["Passwort", "vergessen"],
};

const field =
  "glass-field h-[52px] w-full px-[18px] text-[16px] text-white placeholder:text-[var(--mute)]";
const solid =
  "flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full text-[16px] font-semibold transition-[scale] active:scale-[0.98] disabled:opacity-60";

/** Shared backdrop: the app icon's track glows behind the glass controls. */
function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden px-6 pt-[max(env(safe-area-inset-top),48px)] pb-[max(env(safe-area-inset-bottom),24px)]">
      <div aria-hidden className="auth-glow" />
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col">
        {/* Negative margins trim the empty icon padding around the lanes. */}
        <TrackMark className="pointer-events-none mx-auto -mt-[22px] -mb-[24px] w-[196px] shrink-0 opacity-90" />
        {children}
      </div>
    </div>
  );
}

const SIGNUP_PATH = "/registrieren";

export function LoginPage() {
  const { signIn, signUp, signInWithProvider, sendPasswordReset, authError } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  // Sign-up has its own URL so the browser back button and shared links work.
  const onSignup = location.pathname === SIGNUP_PATH;
  const [reset, setReset] = useState(false);
  const mode: Mode = onSignup ? "signup" : reset ? "reset" : "signin";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Set after sign-up when Supabase wants the address confirmed first.
  const [sentTo, setSentTo] = useState<string | null>(null);

  // Browser back/forward changes the page without go(): drop the old page's
  // messages during render (React's "adjust state on prop change" pattern).
  const [shownPath, setShownPath] = useState(location.pathname);
  if (shownPath !== location.pathname) {
    setShownPath(location.pathname);
    setError(null);
    setInfo(null);
    setSentTo(null);
  }

  const go = (next: Mode) => {
    setError(null);
    setInfo(null);
    setSentTo(null);
    setReset(next === "reset");
    if (next === "signup" && !onSignup) navigate(SIGNUP_PATH);
    // Step back when we came from inside the app, so history keeps no dead entry.
    else if (next !== "signup" && onSignup) {
      if (location.key !== "default") navigate(-1);
      else navigate("/", { replace: true });
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === "reset") {
        const err = await sendPasswordReset(email.trim());
        if (err) setError(err);
        else
          setInfo(
            "Wenn die Adresse existiert, ist eine Mail mit einem Link unterwegs." +
              (isNative ? " Öffne den Link auf diesem Gerät." : ""),
          );
        return;
      }
      const err =
        mode === "signin"
          ? await signIn(email.trim(), password)
          : await signUp(email.trim(), password);
      if (err === "confirm") setSentTo(email.trim());
      else if (err) setError(err);
    } finally {
      setBusy(false);
    }
  };

  const oauth = async (provider: OAuthProvider) => {
    // A second tap would start a second PKCE flow and break the first one.
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const err = await signInWithProvider(provider);
      if (err) setError(err);
    } finally {
      setBusy(false);
    }
  };

  if (sentTo) {
    return (
      <AuthShell>
        <div className="mt-4">
          <MailCheck className="mb-5 h-9 w-9 text-[#ffb347]" strokeWidth={1.75} aria-hidden />
          <h1 className="text-[40px] leading-[0.95] font-black tracking-[-0.03em] [font-stretch:125%]">
            Postfach
            <br />
            prüfen
          </h1>
          <p className="mt-4 text-[16px] leading-snug text-white/80">
            Wir haben einen Link an <span className="font-semibold text-white">{sentTo}</span>{" "}
            geschickt. Öffne ihn{isNative ? " auf diesem Gerät" : ""}, dann bist du angemeldet.
          </p>
        </div>
        <div className="mt-auto pt-5">
          <button
            type="button"
            className={`${solid} bg-[#f3f0ea] text-[#0c0b0a]`}
            onClick={() => go("signin")}
          >
            Zur Anmeldung
          </button>
        </div>
      </AuthShell>
    );
  }

  const [line1, line2] = HEADLINES[mode];
  const verb = mode === "signup" ? "registrieren" : "anmelden";

  return (
    <AuthShell>
      {mode !== "signin" && (
        <div className="absolute top-0 left-0">
          <button
            type="button"
            aria-label="Zurück zur Anmeldung"
            className="glass-btn w-11"
            onClick={() => go("signin")}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </button>
        </div>
      )}
      <div className="mt-4 mb-6">
        <p className="mb-2 text-[13px] font-semibold tracking-[0.08em] text-[var(--mute)] uppercase">
          Athlete
        </p>
        <h1 className="text-[40px] leading-[0.95] font-black tracking-[-0.03em] [font-stretch:125%]">
          {line1}
          <br />
          {line2}
        </h1>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <input
          className={field}
          type="email"
          autoComplete="email"
          placeholder="E-Mail"
          aria-label="E-Mail"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {mode !== "reset" && (
          <input
            className={field}
            type="password"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            placeholder={mode === "signup" ? "Passwort (min. 8 Zeichen)" : "Passwort"}
            aria-label="Passwort"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        <button type="submit" className={`${solid} bg-[#f3f0ea] text-[#0c0b0a]`} disabled={busy}>
          {busy ? "Bitte warten..." : TITLES[mode]}
        </button>
      </form>

      {(error ?? authError) && (
        <p role="alert" className="mt-3 text-[13px] font-semibold text-red-300">
          {error ?? authError}
        </p>
      )}
      {info && (
        <p role="status" className="mt-3 text-[13px] font-semibold text-green-300">
          {info}
        </p>
      )}

      {mode !== "reset" && (
        <>
          <div className="my-4 flex items-center gap-3 text-[13px] text-[var(--mute)]">
            <span className="h-px flex-1 bg-white/15" />
            oder
            <span className="h-px flex-1 bg-white/15" />
          </div>
          <div className="space-y-3">
            {/* Apple HIG: on dark backgrounds the white style, black logo. */}
            <button
              type="button"
              className={`${solid} bg-white font-[system-ui] text-black`}
              disabled={busy}
              onClick={() => void oauth("apple")}
            >
              <AppleLogo className="h-[19px] w-[19px] -translate-y-px" />
              Mit Apple {verb}
            </button>
            <GlassButton
              className="h-[52px] w-full text-[16px] disabled:opacity-60"
              disabled={busy}
              onClick={() => void oauth("google")}
            >
              <GoogleLogo className="h-[19px] w-[19px]" />
              Mit Google {verb}
            </GlassButton>
          </div>
          <p className="mt-4 text-[12px] leading-snug text-[var(--mute)]">
            {mode === "signup" ? "Nach der Registrierung" : "Nach der Anmeldung"} bestätigst du die
            Einwilligung zur Verarbeitung deiner Gesundheitsdaten.
          </p>
        </>
      )}

      <div className="mt-auto pt-5">
        <div className="mb-2 flex items-center justify-between text-[14px] font-semibold">
          {mode === "signin" && (
            <>
              <button className="min-h-11" onClick={() => go("signup")}>
                Neues Konto
              </button>
              <button className="min-h-11 text-[var(--mute)]" onClick={() => go("reset")}>
                Passwort vergessen
              </button>
            </>
          )}
          {mode === "signup" && (
            <p className="text-[var(--mute)]">
              Schon ein Konto?{" "}
              <button
                className="min-h-11 px-1 font-semibold text-white"
                onClick={() => go("signin")}
              >
                Anmelden
              </button>
            </p>
          )}
        </div>
        <LegalLinks className="text-center text-[12px] leading-[44px] text-[var(--mute)]" />
      </div>
    </AuthShell>
  );
}

/** Shown after a password-reset link was opened. */
export function NewPasswordPage() {
  const { setNewPassword } = useAuth();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const err = await setNewPassword(password);
    if (err) setError(err);
    setBusy(false);
  };

  return (
    <AuthShell>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <h1 className="mb-6 text-[40px] leading-[0.95] font-black tracking-[-0.03em] [font-stretch:125%]">
          Neues
          <br />
          Passwort
        </h1>
        <input
          className={field}
          type="password"
          autoComplete="new-password"
          placeholder="Neues Passwort (min. 8 Zeichen)"
          aria-label="Neues Passwort"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit" className={`${solid} bg-[#f3f0ea] text-[#0c0b0a]`} disabled={busy}>
          Speichern
        </button>
        {error && (
          <p role="alert" className="text-[13px] font-semibold text-red-300">
            {error}
          </p>
        )}
      </form>
    </AuthShell>
  );
}
