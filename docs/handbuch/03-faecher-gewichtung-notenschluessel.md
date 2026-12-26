# 3 Fächer, Gewichtung und Notenschlüssel

Auf dieser Seite legst du fest, welche Fächer eine Klasse hat, wie stark die einzelnen Bereiche zählen und ab wie viel Prozent welche Note gilt. Für den Anfang reichen die Fächer; Gewichtung und Notenschlüssel sind schon sinnvoll voreingestellt.

## Fächer anlegen und zuweisen

Jedes Fach legst du einmal an und weist es dann den Klassen zu.

1. Öffne die **Verwaltung** und links **Fächer**. Dort steht die Liste aller deiner Fächer.
2. Klicke auf **Fach anlegen**. Trage das Kürzel wie im Stundenplan ein, z. B. „IF“, und auf Wunsch den ausgeschriebenen Namen, z. B. „Informatik“.

![Verwaltung › Fächer: die Liste der Fächer](bilder/subjects.png)

3. Öffne unter **Klassen** die Klasse und klicke bei **Fächer** auf **Fach zuweisen**.
4. Wähle Fach und Halbjahr.

![Seite der Klasse AX23: Fächer mit Halbjahr und Gewichtung](bilder/admin-class.png)

Wie gerechnet wird, folgt aus dem **Notenschlüssel** der Klasse (Seite 2). Hat ein Fach einen anderen Schlüssel, steht er in der Spalte **Notenschlüssel**; sonst steht dort „wie Klasse“. Ein Fach nimmst du mit dem Papierkorb wieder aus der Klasse; die Daten landen dabei in einer Sicherung, und **Rückgängig** holt sie sofort zurück.

## Gewichtung für alle Fächer

Unter **Verwaltung › Noten › Gewichtung** steht die Grundeinstellung:

![Gewichtung der Grundeinstellung: schriftliche Leistung 50, Mitarbeit 20, Teilleistung 1 20, Teilleistung 2 10](bilder/weights.png)

- Mit **Gewichtung bearbeiten** änderst du die Gewichtungen der Bereiche. Ergeben sie nicht 100, rechnet Classbinder sie anteilig um.
- Dort stellst du auch ein, mit wie viel Prozent die **Vornote** aus dem 1. Halbjahr zählt und ob sie bei allen oder nur bei angehakten Personen einfließt.
- Du kannst die Bereiche dort auch **umbenennen**, z. B. „Teilleistung 1“ in „Präsentation“. Der neue Name erscheint in Tabelle, Gespräch und PDF; die Noten bleiben erhalten.

Änderungen gelten für alle Fächer in offenen Halbjahren. Abgeschlossene Halbjahre bleiben, wie sie sind: Ihre Fächer behalten die bisherigen Werte (Gewichtungen, Vornote, Hinweis auf eine fehlende schriftliche Note), auch wenn du das Halbjahr wieder öffnest, bis du sie am Fach selbst änderst. Nur die Namen der Bereiche ziehen mit.

## Gewichtung für ein einzelnes Fach

Weicht ein Fach ab, klicke auf der Seite der Klasse in der Liste **Fächer** in der Spalte **Gewichtung** auf **Grundeinstellung**. Im Dialog **Gewichtung und Anzahl**:

- **Notenschlüssel:** Nur ändern, wenn das Fach anders bewertet wird als der Rest der Klasse, etwa ein Fach nach IHK-Schlüssel in einer Klasse mit Anlage B/C.
- **Gewichtungen und Vornote:** Leer lassen heißt „wie Grundeinstellung“. Trage nur ein, was abweicht.
- **Namen der Bereiche:** gelten nur für dieses Fach in dieser Klasse.
- **Schriftliches Fach:** Bei „Nein“ zählt die schriftliche Leistung nicht, und die übrigen Bereiche werden hochgerechnet.
- **Auf fehlende Leistungen hinweisen:** Bei „Ein“ zeigt Classbinder ein Warndreieck, wenn die schriftliche Leistung fehlt oder jemand noch gar keine Leistung hat. Bei „Aus“ erscheint kein Hinweis auf fehlende Leistungen, weder in der Tabelle noch in der Seitenleiste. Andere Hinweise, etwa zur Summe der Gewichtungen, bleiben. Die Notenberechnung ändert sich nicht.
- **Geplant:** wie viele Leistungen je Bereich, als Zahl (z. B. 2) oder Spanne (z. B. 2–3). So viele Spalten legt die Tabelle an. Bleibt das Feld leer, zeigt die Tabelle nur, wie viele gehalten wurden.

Danach steht in der Spalte **Eigene Gewichtung**, und unter **Gewichtung** findest du das Fach in der Liste **Fächer mit eigener Gewichtung**.

## Notenschlüssel

Der Notenschlüssel legt fest, ab wie viel Prozent welche Note gilt. Mitgeliefert sind die Schlüssel „Anlage A“, „Anlage B/C und AV“, „Anlage D (EF)“, „Anlage D (Q1/Q2) (Punkte)“ und „IHK (Prozent)“. Die Liste zeigt je Schlüssel, womit er rechnet (Noten oder Prozent) und wer ihn nutzt.

![Verwaltung: Notenschlüssel mit dem, womit sie rechnen, und wer sie nutzt](../assets/grading-keys.png)

Unter **Verwaltung › Noten › Notenschlüssel** kannst du:

- einen Schlüssel **bearbeiten**: die Grenzen ändern (die Bezeichnungen der Noten stehen darunter, einmal für alle Schlüssel),
- einen Schlüssel **kopieren**, z. B. um eine eigene Fassung neben der mitgelieferten zu haben,
- einen **eigenen Schlüssel** anlegen, auch für andere Schulformen, und ihm mit **Rechnen mit** sagen, ob er mit Noten oder in Prozent rechnet (bei Prozent kommt die Note erst am Ende, wie bei der IHK; dann ist der Schalter unten auf „Aus“),
- in jedem Schlüssel den Schalter **Genau x,5 zählt zur besseren Note** setzen. Bei Noten und Punkten ist er zunächst an (2,5 wird 2, 10,5 Punkte werden 11), bei Prozent aus (2,5 sind 80 %, wie in der IHK-Tabelle); jeder Rechenweg hat seine eigene Erklärung unter dem Schalter,
- den Schlüssel einer Klasse oder eines einzelnen Fachs über **Bearbeiten** bzw. den Fach-Dialog festlegen,
- Schlüssel als Datei **exportieren** und **importieren**, etwa um sie mit Kolleginnen und Kollegen zu teilen (nur am Computer).

Die **Bezeichnungen der Noten** („sehr gut“ bis „ungenügend“) legst du unter **Verwaltung › Noten › Bezeichnungen der Noten** einmal fest. Sie gelten für alle Schlüssel und alle Halbjahre, auch für die Punkte: 15 Punkte sind „sehr gut plus“, 14 „sehr gut“, 13 „sehr gut minus“ und so weiter, 0 Punkte „ungenügend“. Eine Ausnahme sind 4 Punkte: Sie heißen „schwach ausreichend“ (so steht es in APO-BK Anlage D § 11 und in der APO-GOSt), gebildet aus „schwach“ und der Bezeichnung der Note 4.

Beim Speichern fragt Classbinder, wofür die Änderung gilt: **Nur neue Fächer** lässt bestehende Fächer bei der bisherigen Fassung, **Alle Fächer, auch bestehende** rechnet alle Fächer in offenen Halbjahren neu. Abgeschlossene Halbjahre bleiben unverändert: ihre Fächer behalten die bisherige Fassung des Schlüssels.

## Stolperstellen

- **Ein Fach lässt sich nicht löschen.** Es ist noch einer Klasse zugewiesen. Nimm es dort zuerst heraus.
- **Mitgelieferte Schlüssel** lassen sich ändern, aber nicht löschen.

---

[← 2 Klassen und Schülerinnen und Schüler anlegen](02-klassen-und-schueler.md) · [Startseite](README.md) · [Weiter: 4 Stunde benoten →](04-stunde-benoten.md)
