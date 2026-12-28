import { useState } from "react";
import { deleteAccount } from "@/lib/account-service";

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await deleteAccount();
    } catch (err) {
      setError((err as Error).message);
      setDeleting(false);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="min-h-11 w-full text-[13px] font-semibold text-[var(--plate-red)]"
      >
        Konto löschen
      </button>
    );
  }
  return (
    <div className="space-y-3 rounded-[18px] p-3 shadow-[inset_0_0_0_1px_rgba(224,38,58,0.45)]">
      <p className="text-xs text-neutral-300">
        Löscht dein Konto und alle Daten endgültig. Das lässt sich nicht rückgängig machen. Vorher
        exportieren, falls du die Daten behalten willst. Zum Bestätigen LÖSCHEN eintippen.
      </p>
      <input
        value={word}
        onChange={(e) => setWord(e.target.value)}
        aria-label="Zum Bestätigen LÖSCHEN eintippen"
        className="glass-field h-[52px] w-full px-4 text-[16px]"
      />
      <div className="flex gap-2">
        <button
          onClick={() => {
            setOpen(false);
            setWord("");
            setError(null);
          }}
          className="h-11 flex-1 rounded-full bg-ink/10 text-[14px] font-semibold"
        >
          Abbrechen
        </button>
        <button
          onClick={() => void confirmDelete()}
          disabled={word !== "LÖSCHEN" || deleting}
          className="h-11 flex-1 rounded-full bg-[var(--plate-red)] text-[14px] font-semibold text-white disabled:opacity-40"
        >
          {deleting ? "Löscht..." : "Endgültig löschen"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
