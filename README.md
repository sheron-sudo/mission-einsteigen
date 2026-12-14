# Mission: Einsteigen — interaktives Video

Eine Webseite, die sich wie eine Spielszene verhält:

1. Start → der **Hinlaufen**-Clip spielt.
2. Danach beginnt nahtlos der **Warten**-Clip (Charakter steht still) und es erscheint **„F drücken“**. Der Clip läuft einmal komplett durch; wenn er zu Ende ist, startet er von vorne – so lange, bis **F** gedrückt wird.
3. **F** (oder Klick/Tipp auf den Hinweis) → der **Einsteigen**-Clip spielt und bleibt auf seinem letzten Bild stehen; kein Extra-Text, die Szene steht einfach.
4. Schon direkt nach dem Startmenü öffnet **Tab** das **Waffenrad** (beim Hinlaufen, beim Warten und nach dem Einsteigen): Je nach Mausposition leuchtet die Waffe in dieser Richtung auf — rechts, links, oben, unten und alle Zwischenrichtungen, weich und frei wechselbar.

Reines HTML/CSS/JavaScript, keine Fremdbibliotheken, kein Server, keine Kosten.

**Online:** https://sheron-sudo.github.io/mission-einsteigen/

Das Startmenü ist ein Bild (`menu.jpg`) mit einem echten PLAY-Knopf darüber — Bild austauschen, Knopf bleibt an derselben Stelle.

---

## Videos austauschen

Die drei Clips liegen im Hauptordner des Repos und heißen genau:

| Datei | Bedeutung |
|---|---|
| `01-walk.mp4`  | Hinlaufen |
| `02-wait.mp4`  | Warten (läuft einmal durch, startet am Ende neu, bis F gedrückt wird) |
| `03-enter.mp4` | Einsteigen |

Zum Austauschen auf GitHub **Add file → Upload files** und die neue Datei mit **demselben Namen** hochladen — sie ersetzt die alte. Nach etwa einer Minute ist die Seite aktualisiert.

Format: **MP4 mit H.264**, quer, 16:9. Kurz halten (5–10 s pro Clip), dann lädt die Seite schnell.

Alternativ kannst du Clips direkt in der App einfügen (*Dateien* oben rechts): sie bleiben dann nur in deinem Browser gespeichert und sind nur für dich sichtbar. Für den Link, den du verschickst, zählen die Dateien im Repo.

## Eingefügte Dateien fest in die Seite legen

Was du in der App einfügst, liegt nur in deinem Browser. Damit deine Videos bei **allen mit dem Link** laufen:

1. **Dateien** öffnen und unten auf **„Meine Dateien mit den richtigen Namen holen"** klicken — du bekommst deine Clips als `01-walk.mp4`, `02-wait.mp4`, `03-enter.mp4` und deine Radbilder als `wheel-1.png` … `wheel-8.png` (mehrere Downloads einmal erlauben).
2. Diese Dateien auf GitHub in den Hauptordner legen: **Add file → Upload files**, hineinziehen, **Commit changes**. Gleiche Namen ersetzen die alten.
3. Nach ein bis zwei Minuten die Seite neu laden (Strg+F5) — fertig, ab jetzt hat jeder mit dem Link deine Videos und Bilder.

Statt Schritt 2 kannst du die Dateien auch mir schicken, dann lade ich sie hoch.

## Waffenrad-Bilder

Acht Felder, im Uhrzeigersinn ab oben: Fäuste, Messer, Pistole, SMG, Schrotflinte, Karabiner, Sniper, RPG.

Zum Setzen die Bilder als `wheel-1.png` bis `wheel-8.png` in den Hauptordner hochladen (gleiche Stelle wie die Videos). Quadratisch, z. B. 256×256 PNG mit transparentem Hintergrund. Ohne Bilder zeigt das Rad neutrale Platzhalter — alles funktioniert trotzdem.

Die Waffennamen stehen in `app.js` ganz oben in der Liste `WEAPONS`.

## Bedienung

- **F** = einsteigen (am Anfang auch Klick/Tipp auf den Hinweis)
- **Tab** = Waffenrad (ab dem Start des Ablaufs, also schon vor dem Einsteigen; offen, solange Tab gehalten wird — am Handy den Hinweis in der Ecke halten)
- **Maus** = Richtung wählen · **Mausrad** oder **Pfeiltasten** = durchschalten
- **Leertaste** oder der Knopf **Pause** oben rechts = anhalten und weiterlaufen lassen (am Handy den Knopf antippen)
- **R** = nochmal von vorne · **Esc** = schließen
- **Vollbild** oben rechts für die Vorführung

## Lokal öffnen

Einfach `index.html` doppelklicken — funktioniert ohne Server. Oder `node server.js` und http://127.0.0.1:3000 öffnen.

## Grenzen

Statische Seite: keine Anmeldung, keine Datenbank, nichts wird gespeichert oder verschickt. Wer die Seite öffnet, sieht nur die Videos, die im Repo liegen.
