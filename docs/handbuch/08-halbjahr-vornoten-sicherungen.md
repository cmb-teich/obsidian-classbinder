# 8 Halbjahr abschließen, Vornoten, Sicherungen

Am Ende eines Halbjahres schließt du es ab, legst das nächste an und nimmst die Endnoten als Vornoten mit. Außerdem erfährst du hier, wie Classbinder deine Daten sichert und wie du einen älteren Stand zurückholst.

## Ein Halbjahr abschließen

Wenn alle Endnoten feststehen:

1. Wähle oben das Halbjahr.
2. Klicke oben rechts in der Notentabelle auf das **Archiv-Symbol** (rechts neben dem Auge; Tooltip „… abschließen (nur noch lesen)“) und bestätige die Rückfrage. Dasselbe erreichst du in der **Verwaltung** unter **Schuljahre**: Dort steht jedes Halbjahr in der Gruppe seines Schuljahres mit dem Schalter **Abgeschlossen**.

Das gilt für alle Klassen und Fächer dieses Halbjahres. Es steht dann in der Auswahl mit dem Zusatz „(abgeschlossen)“. Du kannst alles ansehen und PDFs erstellen, aber nichts mehr ändern. Musst du doch noch etwas korrigieren, öffnest du es mit demselben Symbol wieder (jetzt ein Archiv-Symbol mit Pfeil, Tooltip „… wieder öffnen“). Der Abschluss wird in den Einstellungen des Plugins gespeichert, nicht bei den Noten. Gleicht dein zweites Gerät die Plugin-Einstellungen nicht mit ab, ist das Halbjahr dort weiter offen; schließe es dann auch dort ab.

![Verwaltung › Schuljahre: die Halbjahre des Schuljahres mit dem Schalter „Abgeschlossen“ und oben „Nächstes Halbjahr anlegen“](bilder/years.png)

## Das nächste Halbjahr anlegen

1. Öffne die **Verwaltung** und den Bereich **Schuljahre**.
2. Klicke oben auf **Nächstes Halbjahr anlegen**. Classbinder geht vom neuesten Halbjahr aus, das Fächer hat.
3. Die Fächer aller aktiven Klassen sind vorausgewählt und behalten ihre eigene Gewichtung. Nimm heraus, was wegfällt. Archivierte Klassen und Fächer, die es im neuen Halbjahr schon gibt, stehen nicht in der Liste.
4. Lass **Endnoten als Vorhalbjahr übernehmen** angehakt, wenn die Noten des 1. Halbjahres im 2. Halbjahr mitzählen sollen. Beim Wechsel ins nächste Schuljahr kannst du auch die Notizen der Klassen mitnehmen.
5. Klicke auf **Halbjahr anlegen**.

![Dialog „Nächstes Halbjahr anlegen“ mit den vorausgewählten Fächern und der Option, Endnoten zu übernehmen](bilder/next-term.png)

Es entstehen nur neue Fächer; was es schon gibt, bleibt unverändert, und Noten werden nicht kopiert. Fehlt ein Fach im neuen Halbjahr, weist du es unter **Verwaltung › Klassen** der Klasse zu und wählst dort das Halbjahr.

Übernommen wird je Person die Endnote: dein selbst gesetzter Wert, sonst der Vorschlag. Neue Fächer haben kein Vorhalbjahr. Die Vornote kommt nur aus dem 1. Halbjahr desselben Schuljahres.

## Vornoten im 2. Halbjahr

Im 2. Halbjahr steht in der Notentabelle die Spalte **Vornote**. Je Person entscheidest du mit dem Häkchen, ob die Vornote einfließt; wie stark sie zählt, steht unter dem Spaltennamen (Grundeinstellung 20 %).

- Neben dem Häkchen siehst du, wohin sich der Vorschlag ändern würde, z. B. „1 → 3“.
- Das kleine Symbol mit dem Pfeil nach oben in der Spaltenüberschrift **Vornote** (Tooltip **Vornote einbeziehen, wo sie verbessert**) hakt die Vornote bei allen an, bei denen sie den Vorschlag verbessert.
- Ob die Vornote standardmäßig bei allen oder nur bei angehakten Personen zählt, stellst du unter **Verwaltung › Noten › Gewichtung** ein (Seite 3).

## Sicherungen

![Verwaltung › Sicherung mit „Jetzt sichern“ und „Wiederherstellen“](bilder/backups.png)

Einmal am Tag sichert Classbinder beim Öffnen alle Noten in einen versteckten Ordner `.backups` in der Datenablage. Die letzten 30 Sicherungen bleiben erhalten. Unter **Verwaltung › Sicherung** siehst du die Liste der Sicherungen, und mit **Jetzt sichern** legst du zusätzlich eine an, etwa vor größeren Änderungen.

**Einen älteren Stand zurückholen:**

1. Klicke neben der Sicherung auf **Wiederherstellen**.
2. Classbinder sagt dir, wie viele Dateien sich ändern. Dateien, die seit der Sicherung neu sind, werden entfernt.
3. Bestätige. Vorher sichert Classbinder den jetzigen Stand als eigene Sicherung, und **Rückgängig** holt ihn sofort zurück.

## Stolperstellen

- **Die Schlüsseldatei mit den Namen ist in keiner Sicherung.** Sichere sie selbst, z. B. zusammen mit deinem Vault. Ohne sie siehst du nur Kürzel.
- **Sicherungen liegen im selben Vault.** Geht der Rechner verloren, sind sie mit weg. Sichere den Vault deshalb auch woandershin, so wie es deine Schule erlaubt.
- **Kein Vorhalbjahr zu sehen.** Die Vornote kommt nur aus dem 1. Halbjahr desselben Schuljahres und nur, wenn du beim Anlegen „Endnoten als Vorhalbjahr übernehmen“ angehakt hast.

---

[← 7 Notengespräch, Auswertung und PDF](07-gespraech-auswertung-pdf.md) · [Startseite](README.md) · [Weiter: 9 Häufige Fragen →](09-fragen-datenschutz-geraete.md)
