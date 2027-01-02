import { useEffect, useState } from "react";
import { Browser } from "@capacitor/browser";
import { CalendarDays } from "lucide-react";
import { createFeedToken, deleteFeedToken, feedLinks, getFeedToken } from "@/lib/calendar-feed";
import { isNative } from "@/lib/platform";

const primary =
  "flex h-11 flex-1 items-center justify-center rounded-full bg-cream px-3 text-[13px] font-semibold text-on-cream active:scale-[0.98]";
const secondary =
  "flex h-11 flex-1 items-center justify-center rounded-full bg-ink/10 px-3 text-[13px] font-semibold text-ink active:scale-[0.98] disabled:opacity-40";

// Subscribes Apple or Google Calendar to the training days via a private link.
export function CalendarConnect() {
  // undefined while loading
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    getFeedToken()
      .then(setToken)
      .catch(() => {
        setToken(null);
        setMessage("Kalender-Status nicht erreichbar");
      });
  }, []);

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setMessage(null);
    try {
      setToken(await action());
    } catch {
      setMessage("Das hat nicht geklappt. Bitte erneut versuchen.");
    }
    setBusy(false);
  };

  const links = token ? feedLinks(token) : null;

  const openGoogle = () => {
    if (!links) return;
    if (isNative) void Browser.open({ url: links.google });
    else window.open(links.google, "_blank", "noopener");
  };

  const copy = async () => {
    if (!links) return;
    try {
      await navigator.clipboard.writeText(links.https);
      setMessage("Link kopiert");
    } catch {
      setMessage(links.https);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex min-h-[56px] items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-ink/10">
          <CalendarDays className="h-5 w-5 text-ink" aria-hidden />
        </div>
        <div className="flex-1">
          <p className="text-sm font-semibold">Kalender</p>
          <p className="text-xs text-neutral-500">
            {links ? "Abo-Link aktiv" : "Apple und Google Kalender"}
          </p>
        </div>
      </div>
      <p className="text-xs text-[var(--mute)]">
        Trainingstage stehen als ganztägige Termine im Kalender: Plantage mit Wochentag im Namen (z.
        B. „Montag“), Sport-Routinen mit festen Wochentagen und Sport-Aufgaben. Wer den Link hat,
        sieht diese Namen. Apple bzw. Google rufen sie ab und speichern sie.
      </p>
      {links ? (
        <>
          <div className="flex gap-2">
            <button
              type="button"
              className={primary}
              onClick={() => (window.location.href = links.apple)}
            >
              Apple Kalender
            </button>
            <button type="button" className={primary} onClick={openGoogle}>
              Google Kalender
            </button>
          </div>
          <div className="flex gap-2">
            <button type="button" className={secondary} onClick={() => void copy()}>
              Link kopieren
            </button>
            <button
              type="button"
              className={secondary}
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await deleteFeedToken();
                  return null;
                })
              }
            >
              Link löschen
            </button>
          </div>
          <p className="text-xs text-[var(--mute)]">
            Google übernimmt Änderungen oft erst nach Stunden. Klappt der Google-Button am Handy
            nicht: Link kopieren und am Computer unter „Weitere Kalender → Per URL“ einfügen.
          </p>
        </>
      ) : (
        <button
          type="button"
          className={`${secondary} w-full`}
          disabled={busy || token === undefined}
          onClick={() => void run(createFeedToken)}
        >
          Kalender verbinden
        </button>
      )}
      {message && (
        <p role="status" className="text-center text-xs break-all text-[var(--mute)]">
          {message}
        </p>
      )}
    </div>
  );
}
