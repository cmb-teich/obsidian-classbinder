// Beispiel einer eigenen Typst-Vorlage für Classbinder (Anleitung: docs/typst-vorlage.md).
// Das Plugin ruft auf: typst compile --root / --input daten=<Pfad zur JSON-Datei> benotung.typ <Ziel.pdf>
// Die JSON-Datei enthält { school: Text oder none, sheets: [ … eine Benotung je Person … ] }.

#let daten = json(sys.inputs.daten)

#set page(paper: "a4", margin: (top: 15mm, bottom: 15mm, left: 20mm, right: 16mm))
#set text(size: 9.5pt, lang: "de")

#let grau(t) = text(fill: luma(90), t)
#let etikett(t) = text(size: 7.5pt, fill: luma(90), upper(t))

#let benotung(s) = {
  if daten.school != none { align(right, grau(daten.school)); line(length: 100%, stroke: 0.4pt + luma(150)) }
  v(4mm)
  text(size: 20pt, weight: 600)[Benotung]
  v(3mm)
  grid(columns: (2fr, 1fr, 1fr, 1.4fr, 1.4fr), column-gutter: 5mm, row-gutter: 1mm,
    etikett[Name], etikett[Klasse], etikett[Fach], etikett[Lehrkraft], etikett[Zeitraum],
    text(size: 11pt, s.name), text(size: 11pt, s.className), text(size: 11pt, s.subject), text(size: 11pt, s.teacher), text(size: 11pt, s.term),
  )
  v(6mm)
  grid(columns: (40mm, 1fr), column-gutter: 7mm,
    rect(width: 100%, stroke: 0.75pt, radius: 1mm, inset: 4mm)[
      #etikett[Endnote] \
      #text(size: 34pt, weight: 600, s.final.grade) \
      #grau[#s.final.decimalLabel #s.final.decimal] \
      #text(weight: 600, s.final.label)
    ],
    {
      table(columns: (1fr, auto, auto), stroke: none, align: (left, right, right),
        table.hline(y: 1, stroke: 0.75pt),
        [*Bereich*], [*Schnitt*], [*Anteil*],
        ..s.categories.map(c => (c.name, c.mean, c.share)).flatten(),
      )
      for l in s.lines [#l.label #h(1fr) #l.value \ ]
    },
  )
  // Weitere Felder je Benotung: participation (oder none), entries, remarks, exportDate, note; Aufbau in plugin/src/data-sheet.ts.
  if s.remarks.len() > 0 {
    v(5mm); text(weight: 600)[Bemerkungen]; linebreak()
    for r in s.remarks [#grau(r.date) #r.note \ ]
  }
}

#for (i, s) in daten.sheets.enumerate() {
  if i > 0 { pagebreak() }
  benotung(s)
}
