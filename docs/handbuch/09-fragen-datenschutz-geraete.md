# 9 Häufige Fragen, Datenschutz, mehrere Geräte

## Datenschutz in Kürze

- **Alles bleibt bei dir.** Classbinder speichert nur in deinem Vault. Es hat keinen Server, schickt keine Daten weg und zählt nichts mit.
- **Noten ohne Namen.** In den Notendaten steht je Person nur ein zufälliges Kürzel wie „GV390“. Die Namen stehen allein in der Schlüsseldatei.
- **Namen ausblenden.** Vor dem Beamer blendet das durchgestrichene Auge in der Notentabelle alle Namen aus.
- **Freitexte.** Bemerkungen und Notizen enthalten nur dann Namen, wenn du sie hineinschreibst. Schreibe dort keine Namen anderer Personen und keine Gesundheitsangaben.
- **Import.** Aus einer Untis-Liste übernimmt Classbinder nur Name, Klasse, Eintritt, Austritt und E-Mail. Die Datei selbst wird nicht gespeichert.

Bevor du echte Noten einträgst, kläre mit deiner Schule, ob und wo du Notendaten mit eigener Software führen darfst. Mehr dazu steht in [Datenschutz](../datenschutz.md).

## Mehrere Geräte

Classbinder läuft am Computer, auf dem Tablet und auf dem Handy. Was überall geht und was nur am Computer:

| Funktion | Computer | Tablet und Handy |
|---|---|---|
| Notentabelle, Stunde benoten, Leistungen, Auswertung, Verwaltung, Gesprächsansicht | ✓ | ✓ |
| Gesprächsansicht in eigenem Fenster | ✓ | – |
| Import aus CSV | ✓ | ✓ |
| Namen aus einer Schlüsseldatei **im** Vault | ✓ | ✓ |
| Schlüsseldatei **außerhalb** des Vaults | ✓ | – (nur Kürzel) |
| Benotung und Mitarbeitsliste als PDF | ✓ | – |
| Notenschlüssel als Datei importieren und exportieren | ✓ | – |

So klappt es mit mehreren Geräten:

- **Schlüsseldatei in den Vault legen,** wenn du auf Tablet oder Handy Namen sehen willst. Liegt sie außerhalb, zeigt das mobile Gerät nur Kürzel.
- **Nicht gleichzeitig dasselbe Fach bearbeiten.** Die Daten werden so abgeglichen, wie dein Vault abgeglichen wird, z. B. über Obsidian Sync oder einen Cloud-Ordner. Trägst du auf zwei Geräten gleichzeitig Noten im selben Fach ein, kann eine Konfliktkopie entstehen, die nicht von selbst zusammengeführt wird.
- **Erst abgleichen lassen, dann weiterarbeiten,** wenn du das Gerät wechselst. Hat ein anderes Gerät eine Datei inzwischen geändert, speichert Classbinder nicht darüber, sondern meldet „Nichts gespeichert …“, lädt neu und du gibst die letzte Eingabe noch einmal ein.
- **Abgeschlossene Halbjahre** gelten je Gerät, wenn die Plugin-Einstellungen nicht mit abgeglichen werden (Seite 8).

## Häufige Fragen

**Kann ich Classbinder ohne Namen nutzen?**
Ja. Ohne Schlüsseldatei stehen überall nur die Kürzel.

**Ich habe aus Versehen eine Note geändert. Wie hole ich sie zurück?**
Nach jeder Änderung steht unten eine Meldung mit **Rückgängig**. In der Stundenansicht geht auch Strg+Z (Mac: Cmd+Z). Für größere Rückgriffe gibt es die [Sicherungen](08-halbjahr-vornoten-sicherungen.md#sicherungen).

**Warum zählt eine fehlende Arbeit nicht als 6?**
Leere Felder und „entschuldigt“ bleiben bewusst außen vor. Eine 6 trägst du ausdrücklich ein.

**Warum weicht meine Handrechnung in der zweiten Nachkommastelle ab?**
Classbinder rechnet mit exakten Brüchen und rundet erst bei der Anzeige. Wer mit gerundeten Zwischenwerten rechnet, kommt manchmal knapp daneben. Den genauen Weg zeigt [Seite 6](06-so-entsteht-die-note.md).

**Muss ich der berechneten Note folgen?**
Nein. Die Endnote ist ein Vorschlag. Du kannst sie jederzeit selbst festlegen; der Vorschlag bleibt sichtbar.

**Kann ich die Bereiche anders nennen, z. B. „Präsentation“ statt „Teilleistung 1“?**
Ja, unter **Verwaltung › Fächer und Noten › Gewichtung** für alle Fächer oder in der Klasse für ein einzelnes Fach (Seite 3). Die Noten bleiben erhalten.

**Wo liegen meine Daten?**
Im Ordner der Datenablage in deinem Vault, standardmäßig „Classbinder/Daten“. Es sind einfache Textdateien; du brauchst sie nicht zu öffnen.

**Ich habe einen Fehler gefunden oder eine Idee.**
Melde beides gern als [Issue auf GitHub](https://github.com/niklasteich/obsidian-classbinder/issues/new/choose). Bitte nie echte Namen oder Noten in Meldungen oder Bildschirmfotos.

---

[← 8 Halbjahr abschließen](08-halbjahr-vornoten-sicherungen.md) · [Startseite](README.md)
