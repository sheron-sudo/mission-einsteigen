# Mission: Einsteigen — interaktives Video

Eine Webseite, die sich wie eine Spielszene verhält:

1. Du startest, der **Hinlaufen**-Clip spielt.
2. Danach beginnt nahtlos der **Warten**-Clip (läuft in Schleife, Charakter steht still) und es erscheint **„F drücken“**.
3. Beim Drücken von **F** (oder Klick/Tipp auf den Hinweis) spielt der **Einsteigen**-Clip, danach steht „Im Auto“.
4. **Q** öffnet das **Waffenrad**. Je nach Mausposition leuchtet die Waffe in dieser Richtung auf — rechts, links, oben, unten und die Zwischenrichtungen. Man kann frei und weich hin und her wechseln.

Reines HTML/CSS/JavaScript, keine Fremdbibliotheken, kein Server, keine Kosten.

---

## 1. Deine Dateien einfügen

Es gibt zwei Wege — beide führen zum gleichen Ergebnis.

**Weg A — in der App (zum Ausprobieren):** oben rechts auf **Dateien** klicken.
- `1 · Hinlaufen`, `2 · Warten`, `3 · Einsteigen` — der Reihe nach eine Videodatei wählen.
- Oder **alle drei auf einmal** wählen: sie werden in der Reihenfolge der Dateinamen zugeordnet.
- Du kannst die Videos auch einfach **ins Fenster ziehen** (Drag & Drop).
- Die Dateien bleiben im Browser gespeichert (IndexedDB) und sind beim nächsten Öffnen noch da.

**Weg B — fest im Ordner (für den Link, den du verschickst):**
Lege die Dateien mit genau diesen Namen in den Ordner `assets/`:

| Datei | Bedeutung |
|---|---|
| `assets/01-walk.mp4`  | Hinlaufen |
| `assets/02-wait.mp4`  | Warten (Schleife) |
| `assets/03-enter.mp4` | Einsteigen |

Dann läuft die Seite bei jedem, der den Link öffnet — ohne dass jemand etwas einfügen muss.
Die Dateien in `assets/` haben Vorrang, wenn in der App nichts eingefügt wurde.

Format: **MP4 mit H.264** (das kann jeder Browser). Am besten quer, 16:9, 1080p oder 720p.

## 2. Waffenrad-Bilder

Acht Felder, im Uhrzeigersinn ab oben:

| Bild | Waffe |
|---|---|
| `assets/wheel/1.png` | Fäuste |
| `assets/wheel/2.png` | Messer |
| `assets/wheel/3.png` | Pistole |
| `assets/wheel/4.png` | SMG |
| `assets/wheel/5.png` | Schrotflinte |
| `assets/wheel/6.png` | Karabiner |
| `assets/wheel/7.png` | Sniper |
| `assets/wheel/8.png` | RPG |

Quadratische Bilder sehen am besten aus (z. B. 256×256 PNG mit transparentem Hintergrund).
Alternativ in der App unter **Dateien → Waffenrad (Bilder)** einzeln zuweisen.
Ohne Bilder zeigt das Rad neutrale Platzhalter — der Ablauf funktioniert trotzdem.

Die Waffennamen selbst stehen in `app.js` ganz oben in der Liste `WEAPONS` und lassen sich ändern.

## 3. Bedienung

- **F** = einsteigen (am Anfang auch Klick/Tipp auf den Hinweis)
- **Q** = Waffenrad auf/zu (kurz tippen schaltet um, gedrückt halten und loslassen schließt)
- **Maus** = Richtung im Waffenrad wählen · **Mausrad** oder **Pfeiltasten** = durchschalten
- **R** = nochmal von vorne
- **Esc** = Waffenrad/Dateien schließen

## 4. Gratis online stellen

Die Seite besteht nur aus Dateien — jeder kostenlose Static-Hoster reicht.

**GitHub Pages (dauerhaft, kostenlos):**
1. Kostenloses Konto auf github.com anlegen.
2. Neues Repository, z. B. `mission-einsteigen`, **Public**.
3. Alle Dateien aus diesem Ordner hochladen (index.html, style.css, app.js, assets/).
4. Settings → Pages → Branch `main`, Ordner `/root` → Save.
5. Nach ein bis zwei Minuten: `https://DEINNAME.github.io/mission-einsteigen/`

**Netlify Drop (schnell, kostenlos):** app.netlify.com/drop öffnen und den ganzen Ordner hineinziehen.

Der Link funktioniert dann bei deiner Lehrerin ohne Installation. Tipp: Handy und Tablet gehen auch, „Vollbild“ oben rechts macht es bildschirmfüllend.
