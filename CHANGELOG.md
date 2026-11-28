# Changelog

Alle Änderungen an Website und Backend, neueste zuerst. Dieses Dokument wird bei jedem Commit nachgeführt.

## 28.11.2026

### Backend
- Kontakt-Import versteht auch «Vorname | Nachname | Nummer» und überspringt Zeilen, die nur eine Nummer enthalten.
- `c48df02` Kontakte per iPhone-Kurzbefehl ins Teilen-Register: Zugang `/api/import-contacts` mit geheimem Schlüssel (`CONTACTS_TOKEN`), Anleitung im Teilen-Register. Neue Personen: WhatsApp-Nummer, Sprache Englisch, Duplikate werden übersprungen.
- `5498bd0` Knopf «✨ Texte neu» in der Schulliste: Claude schreibt die persönlichen Absätze aller Schulen im Status Entwurf neu. Alte Texte bleiben im Protokoll und in einer Sicherungsdatei.
- `dd4a315` Persönlicher Absatz in der Schulliste antippbar: klappt auf den ganzen Text auf und wieder zu. Das Textfeld im Formular ist grösser.
- `729f452` Import deutlich ausgebaut: Mit API-Key recherchiert Claude die Schule per Websuche (Kontakt, Adresse, Alter, Besonderheiten, Hinweise) und schreibt einen konkreten Absatz. Zusätzlich robustere Seitenabfrage und Protokoll der Abrufe.
- `868138b` Import auch mit der Website der Schule statt Google-Maps-Link: Name, Adresse, Kontakt, Standort und Distanz werden von dort gelesen.
- `f0cc371` Optional mit Claude: Ist `ANTHROPIC_API_KEY` gesetzt, liest Claude die Website der Schule und schreibt den persönlichen Absatz, erkennt Altersstufe und warnt bei Hinweisen wie später Eröffnung. Ohne Key bleibt die Regelsuche.
- `df67be7` Kontaktsuche korrigiert: falsche oder geparkte Domains werden übersprungen, geschützte E-Mail-Adressen (Cloudflare) werden gelesen, weitere Treffer und Domain-Varianten werden geprüft.
- `c92af76` Maps-Import sucht jetzt selbst Website, E-Mail, Telefon/WhatsApp, Altersstufe und Sprache der Schule und schlägt einen Absatz für Seite und Brief vor. Nur leere Felder werden gefüllt.
- `7aa90a8` Cornerstone College Canggu vervollständigt (E-Mail, WhatsApp, Altersstufen, persönlicher Absatz, Hinweis zur Eröffnung im Juli 2027). Vorhandene Einträge werden nur in leeren Feldern ergänzt.
- `688de24` Korrektur: Adress-Aufbereitung der Standortsuche schnitt «Kabupaten» falsch ab.
- `c0ba8bc` Maps-Import: zusätzliche Standortsuche (OpenStreetMap-Varianten und Photon). Wird kein Standort gefunden, werden Name und Adresse trotzdem übernommen.
- `f480a44` Maps-Import versteht jetzt Links, die nur Name und Adresse enthalten (z. B. «Cornerstone College Canggu»): Der Standort wird über OpenStreetMap gesucht, die Adresse kommt direkt aus dem Link.
- `b3f24ca` Korrektur Maps-Import: Es werden nur noch Standorte in Indonesien akzeptiert. Zuvor konnte der Link falsche Koordinaten (z. B. Kalifornien) und eine falsche Adresse liefern.
- `2f945ce` Maps-Kurzlinks mit mehreren Browserkennungen.
- `2f945ce` Google-Maps-Kurzlinks: Auswertung nochmals verbessert (Anfrage mit mehreren Browserkennungen, Ziel-Link im Seitentext, Fehlermeldung nennt die versuchten Schritte).
- `bcd5315` Google-Maps-Import robuster: Kurzlinks werden über mehrere Weiterleitungen und notfalls aus der Seite selbst ausgelesen, Koordinaten lassen sich direkt einfügen, Fehlermeldung zeigt, wo der Link endete.
- `e6ef82a` Duplikat-Prüfung beim Anlegen einer Schule (gleicher Name oder Standort unter 150 m). Warnung schon beim Maps-Link, beim Speichern Rückfrage «Trotzdem anlegen?».
- `ad7077a` Changelog bereinigt.
- Changelog bereinigt: doppelte Zeilen entfernt, ID ergänzt.
- `005f3b4` Wochenrückblick-Mail übersichtlicher: Zeitraum, Abschnitte mit Linien und Aufzählungen, Gesamtstand, Nachfassen, Termine und nächste Schulen, Link zum Backend.
- `1660ef4` Changelog: fehlende Commit-IDs ergänzt.
- `6414413` Neue Startseite «Heute»: Nachfassen fällig, Termine, beste Entwürfe zum Anschreiben und Wochenrückblick (mit Mail-Knopf).
- `6414413` Pro Schule: Kontaktprotokoll (Status-Änderungen werden automatisch protokolliert), Termin mit Kalender-Download (.ics), drei Kriterien-Häkchen, Absage-Grund und Score (Priorität, Distanz, Kriterien, Kontakt, Aktivität, auch als Sortierung).
- `6414413` Sammelversand: Schulen markieren und nacheinander per WhatsApp oder Mail öffnen, auf Wunsch automatisch auf «Gesendet».
- `6414413` Schule per Google-Maps-Link erfassen (Name, Standort, Distanz und Rollerzeit werden ergänzt).
- `6414413` Karte aller Schulen mit Pererenan als Startpunkt, Farbe nach Priorität, respektiert die Filter.
- `6414413` Checkliste nach der Zusage (Visum, PHSG, Versicherung, Flug und mehr) mit eigenen Punkten und Fortschrittsbalken.
- `6414413` Nachfassen per WhatsApp wird automatisch protokolliert und verschiebt die nächste Fälligkeit um 7 Tage.
- `a4f5356` Sortierung (Priorität, Distanz, Alter der Kinder, Aktivität, Nachfassen, Neueste, Name) und Filter «Alter der Kinder». Altersspanne steht auf jeder Schulkarte (grobe Angabe).
- `d6e1954` Distanz und Rollerzeit ab The R Apartments (Pererenan) bei jeder Schule, dazu Distanz-Filter. Grobe Schätzung aus Kartenkoordinaten.
- `bcd85f8` Interne Notiz direkt auf der Karte: gelbes Notizfeld mit zwei Zeilen, Antippen klappt die ganze Notiz auf, ✎ ändert sie direkt, ohne «Bearbeiten».
- `23715a8` Changelog: Commit-IDs ergänzt.
- `e5e5352` Korrektur: Im Teilen-Register stand «Noch nicht geöffnet» doppelt. Der rote Hinweis erscheint jetzt nur noch als «Nachfassen fällig», wenn seit 7+ Tagen nichts passiert ist.
- `fe511ce` Korrektur: Schaltflächen «Backup» und «Abmelden» im Kopfbereich überlagerten sich auf dem Handy.
- `fec2b66` Drag & Drop: Schule am Griff ⠿ ziehen, links erscheinen Blasen für Priorität und Status, loslassen setzt den Wert. Neue Filter (Suche, Status, Priorität, Aktivität, Kontakt, Nachfassen fällig) und dieser Changelog als eigener Reiter.
- `07fadf4` 22 weitere Bali-Schulen vorerfasst (insgesamt 29), Priorität 1 bis 3 mit Sortierung und Filter.
- `63b3981` WhatsApp-Nummern bei den Schulen. «Nachfassen» öffnet direkt den Chat.
- `e61bffe` Teilen-Register: WhatsApp-Nummer der Person, direkter Chat-Link.
- `abf7c0a` Teilen-Register: Personen erfassen, die die Seite weiterleiten sollen, mit eigenem Link und Statistik.
- `7c4a396` Button «Nachfassen» mit fertigem WhatsApp-Text in der Sprache der Schule.
- `da90642` Sieben Schulen mit «Warum diese Schule»-Absatz vorerfasst, Button «Mail öffnen» mit Download-Links.
- `2bf07eb` Admin-Dashboard, persönliche Schul-Links, anonyme Statistik, Brief-PDFs pro Schule.
- `18f3af5` Technische Anpassung für Railway (Node 20, pdfkit 0.15.2).

### Dokumente
- `ff9efdd` Unterschrift von Larissa auf allen Motivationsschreiben (allgemein und pro Schule).
- `cac500a` Word-Versionen entfernt, nur noch PDFs.
- `3b74296` Lebenslauf mit Foto, Kursanbieter als «Elevate Villas Bali».
- `86d35ce` Formeller Lebenslauf und Motivationsschreiben auf Englisch, Deutsch und Indonesisch.

### Website
- `0da5332` Korrektur: Auf der Seite stand «drei Sprachen», es sind vier (Deutsch, Indonesisch, Englisch, Französisch). Angepasst in Titel-Text und Sprachenkarte (EN/DE/ID).
- `6dbe65f`, `9dd3eb5`, `448edf5`, `f18cdcf` Impressum, Datenschutz und Haftungsausschluss (EN/DE/ID), unscheinbar im Fussbereich.
- `d113205` Begrüssungsvideo von Larissa unter dem Seitenanfang.
- `7c4a396` Abschnitt «15-Minuten-Videogespräch» (EN/DE/ID).
- `d85a609` Schweizer Schultypen mit englischen und indonesischen Begriffen, Deutsch als Untertitel.
- `8112185` Videos und Bilder laden auch auf den persönlichen Seiten.
- `00da081` Porträt vergrössern per Klick.
- `a033eff` Favicon und Touch-Icon.
- `638b82e` Porträt im Kopfbereich und im Kontakt.
- `812eec5` Layout: ausgerichtete Sprachkarten, kein seitliches Scrollen, Ich-Perspektive.
- `df75dd8` Abschnitt zur Nutzung von KI.
- `b42d821` WhatsApp-Button, Link pro Schule, Teilen-Button, Vorschaubild.
- `de8f5da` Kürzere Seite, Video im Kopfbereich, Bali-Clips.
- `df6658a` Erste Version der Seite auf Englisch, Deutsch und Indonesisch mit Node-Server.
- `a745a64` Repository angelegt.
