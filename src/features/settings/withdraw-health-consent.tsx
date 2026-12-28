import { useState } from "react";
import { withdrawConsent } from "@/lib/consent";

// Withdrawing has to be as easy as giving consent (GDPR Art. 7(3)): one tap
// plus a confirmation. The consent screen then offers export and deletion.
export function WithdrawHealthConsent({ onError }: { onError: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const withdraw = async () => {
    setBusy(true);
    try {
      await withdrawConsent("ai_processing");
      await withdrawConsent("health_data");
    } catch (err) {
      onError((err as Error).message);
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="min-h-11 w-full text-[13px] text-[var(--mute)]"
      >
        Einwilligung für Gesundheitsdaten widerrufen
      </button>
    );
  }
  return (
    <div className="space-y-3 rounded-[18px] p-3 shadow-[inset_0_0_0_1px_var(--color-border)]">
      <p className="text-[13px] text-ink/80">
        Die App speichert dann nichts Neues mehr und ist gesperrt, bis du wieder einwilligst. Deine
        Daten bleiben erhalten. Du kannst sie danach exportieren oder dein Konto löschen.
      </p>
      <div className="flex gap-2">
        <button
          onClick={() => setOpen(false)}
          className="h-11 flex-1 rounded-full bg-ink/10 text-[14px] font-semibold"
        >
          Abbrechen
        </button>
        <button
          onClick={() => void withdraw()}
          disabled={busy}
          className="h-11 flex-1 rounded-full bg-cream text-[14px] font-semibold text-on-cream disabled:opacity-40"
        >
          {busy ? "Bitte warten..." : "Widerrufen"}
        </button>
      </div>
    </div>
  );
}
