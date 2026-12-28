# NOTES

## Stand (2026-12-24)

- Repo `AdrianAdem/athlete-dashboard`, Branch `feat/v5-redesign`, live über GitHub Pages: https://adrianadem.github.io/athlete-dashboard/
- main = PR #37 (8da4e5a). Kein offener PR.
- Älterer Gesamtstand: `../fitness-app/NOTES.md` (2026-12-09). Ausführliche Session-Notizen: `~/Library/Application Support/Claude/side-session-notes/local_daed5ca9-bde3-4294-a4fd-60cde9d6b6de/v5-redesign-theme.md`.

Zuletzt geliefert (#26–#37):
- Widgets in allen Größen, Garmin-Widgets, Widget-Galerie mit Live-Vorschau, Anbieter-Auswahl davor, Anbieter-Logos.
- Live-Training neu: ganze Seite scrollt, X bricht ab und löscht gespeicherte Sätze, Zurück/Nächste unten, letzte Übung "Training beenden". Trainingsübersicht minimal.
- Ladezeiten: Queries parallel (Dashboard, Ernährung, Statistik), Tab-Code vorladen, Ausdauer-Liste nur nötige Spalten.
- Light/Dark Mode mit Schalter System/Hell/Dunkel (aa1af75).

## Einwilligung (2026-12-28)

- Version "2026-12" in `src/lib/consent.ts`; `food-lookup` prüft dieselbe Version. iOS-App neu bauen, sonst zeigt sie die alten Texte.
- Migration 021: ohne Einwilligung kein Insert/Update auf Gesundheitstabellen. `strava-sync` und `garmin-sync.mjs` prüfen selbst.

## Entscheidungen

- Eigene PRs nach grüner CI automatisch mergen (Adrians Anweisung).
- Kein Apple-Logo für Apple Health: Apple-Regeln erlauben es erst mit echter Integration und nur als Apple-Artwork.
- Oura/Polar: keine offizielle Logo-Quelle, Platzhalter-Icons.
- Datenbank ist winzig: Ladezeit hängt an Round Trips, nicht an Datenmenge.
- Theme ist Geräte-Einstellung (localStorage `athlete-theme`), kein Profilfeld.

## Offen

Umzug zu Cloudflare Pages (`athlete.latentdev.de`, 2026-12-25):
- Code baut für beide Ziele (`CF_PAGES=1` → Basis `/`).
- Deploy läuft über `.github/workflows/cloudflare.yml` (Wrangler), kein lokaler Schritt.
- Adrian: Cloudflare-Konto, Token und Account-ID als GitHub-Secrets, DNS, Supabase Redirect-URL, Secret `APP_URL`, Login und Strava prüfen, erst dann Repo privat.
- Danach: `deploy.yml` und GitHub-Pages-Basispfad entfernen, `APP_URL`-Standard in `strava-auth` anpassen.

Von Adrian am iPhone zu prüfen:
- Ausdauer-Liste zeigt Aktivitäten mit Kartenlinie (neue Spaltenauswahl nie gegen echte DB gelaufen).
- Training abbrechen: danach nicht unter "Letzte Trainings".
- Live-Training: verdeckt Tastatur untere Sätze?

Bei Adrian:
- Apple-/Google-Login in Supabase aktivieren.
- Garmin-Uhr mit Garmin Connect synchronisieren (letzte Werte 15. Juli).
- Store-Screenshots.

Noch nicht gebaut:
- Daten-Cache zwischen Tab-Wechseln (größter Ladezeit-Rest, Architektur-Umbau).
- design-juror + floor-auditor über Hell und Dunkel.
- Anbindung Apple Health, Health Connect, Oura, WHOOP, Polar.
- Kleinere Restfälle: Abbrechen bei alten Sessions ohne log_id, RLS-Delete meldet Erfolg, Statistik ohne Stale-Guard, Home-Header kürzt Namen bei 320 px.
