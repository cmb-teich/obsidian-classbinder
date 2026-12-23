# Datenschutz

Classbinder verarbeitet Leistungsdaten von Schülerinnen und Schülern. Diese Seite sagt, was das Plugin dafür tut und was du vor dem ersten echten Eintrag selbst klären solltest. Sie ist keine Rechtsberatung.

## Was das Plugin tut

- **Nur lokal.** Kein Netzzugriff, kein Server, keine Telemetrie. Alle Daten liegen als JSON in einem Ordner deines Vaults und werden mit dem synchronisiert, womit du den Vault synchronisierst.
- **Kürzel statt Namen.** Die Notendaten enthalten nur zufällige Kürzel mit Prüfziffer (z. B. `KX482`), nie aus dem Namen abgeleitet und nie wiederverwendet.
- **Namen in einer eigenen Datei.** Namen und E-Mail-Adressen stehen nur in der Schlüsseldatei (CSV). Sie liegt außerhalb der Datenablage, wahlweise im Vault oder außerhalb davon; ohne sie zeigt das Plugin nur Kürzel. Sie ist nicht Teil der automatischen Sicherungen.
- **Namen ausblenden.** Ein Klick zeigt die ganze Ansicht mit Kürzeln, etwa am Beamer.
- **Sparsamer Import.** Der CSV-Import (z. B. aus Untis) liest die Datei nur im Speicher und übernimmt Name, Klasse, Ein- und Austrittsdatum und E-Mail-Adresse, nie Geschlecht oder Telefonnummern.
- **Notizen und Bemerkungen** sind freier Text zu einer Person. Sie bleiben lokal. Notizen kommen nie ins PDF, Bemerkungen nur, wenn du sie beim Export auswählst. Trage dort keine Angaben über andere Personen ein.
- **PDF nur auf Wunsch.** Benotungen entstehen nur, wenn du sie exportierst, in dem Ordner, den du einstellst.

## Was du vorher klären solltest

- **Erlaubnis der Schule.** In NRW brauchen Lehrkräfte für die Verarbeitung von Schülerdaten auf privaten Geräten eine Genehmigung der Schulleitung. Kläre, ob dein Gerät und dein Speicherort (lokal, Cloud-Ordner der Schule) zulässig sind.
- **Speicherort der Schlüsseldatei.** Lege fest, wo die Datei mit den Namen liegt, und schütze das Gerät (Anmeldung, Festplattenverschlüsselung).
- **Aufbewahrung und Löschung.** Kläre mit deiner Schule, wie lange Einzelleistungen, Endnoten, Notizen und PDFs aufbewahrt werden, und lösche sie danach.
- **Weitergabe.** Gib Benotungen nur auf den Wegen weiter, die deine Schule vorsieht.

Die Kürzel sind eine Schutzschicht, keine Rechtsgrundlage. Verantwortlich für die Verarbeitung bleibt die Schule, die Notengebung liegt bei der Lehrkraft (siehe „Verantwortung und Haftung“ in der README).
