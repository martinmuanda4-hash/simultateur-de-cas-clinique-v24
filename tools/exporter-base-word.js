#!/usr/bin/env node
"use strict";
/*
 * Génère le Word « base des cas cliniques » depuis sources-cas/base-cas-cliniques.json.
 *   node tools/exporter-base-word.js            -> MEDICS_base_cas_cliniques.docx (dossier courant)
 *   node tools/exporter-base-word.js sortie.docx
 * Nécessite le paquet npm « docx » (déjà installé dans l'environnement de Claude).
 */
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, HeadingLevel, AlignmentType, LevelFormat,
  WidthType, BorderStyle, ShadingType, Footer, PageNumber
} = require("docx");

const SOURCE = path.join(__dirname, "..", "sources-cas", "base-cas-cliniques.json");
const out = process.argv[2] || "MEDICS_base_cas_cliniques.docx";
const base = JSON.parse(fs.readFileSync(SOURCE, "utf8"));

const FONT = "Arial";
const WIDTH = 9638; // A4, marges 2 cm (11906 - 2 x 1134 = 9638 DXA)
const line = { style: BorderStyle.SINGLE, size: 4, color: "B8C0CC" };
const borders = { top: line, bottom: line, left: line, right: line };

const run = (text, opts = {}) => new TextRun({ text, font: FONT, size: 22, ...opts });
const para = (text, opts = {}) => new Paragraph({ spacing: { after: 120 }, children: [run(text, opts.run)], ...opts.p });

function table(header, rows) {
  const n = header.length;
  const weights = header.length === 2 ? [2200, WIDTH - 2200] : header.length === 4 ? [1100, 3900, 2000, 2638] : header.length === 5 ? [900, 3300, 1500, 1100, 2838] : Array(n).fill(Math.floor(WIDTH / n));
  const total = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => Math.round((w * WIDTH) / total));
  widths[n - 1] += WIDTH - widths.reduce((a, b) => a + b, 0);
  const cell = (text, i, head) => new TableCell({
    borders, width: { size: widths[i], type: WidthType.DXA },
    shading: head ? { fill: "E6EEF8", type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 70, bottom: 70, left: 110, right: 110 },
    children: [new Paragraph({ children: [run(text, { bold: head, size: 20 })] })]
  });
  return new Table({
    width: { size: WIDTH, type: WidthType.DXA }, columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: header.map((h, i) => cell(h, i, true)) })]
      .concat(rows.map((r) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i, false)) })))
  });
}

function blocks(list) {
  const out = [];
  list.forEach((b) => {
    if (b.t === "p") out.push(para(b.text));
    else if (b.t === "ul") b.items.forEach((it) => out.push(new Paragraph({ numbering: { reference: "puces", level: 0 }, spacing: { after: 80 }, children: [run(it)] })));
    else if (b.t === "table") { out.push(table(b.header, b.rows)); out.push(new Paragraph({ spacing: { after: 120 }, children: [] })); }
  });
  return out;
}

const children = [];
children.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [run(base.titre, { bold: true, size: 40 })] }));
children.push(new Paragraph({ spacing: { after: 200 }, children: [run(base.version, { italics: true, color: "55606E" })] }));
children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [run("Registre", { bold: true, size: 28 })] }));
children.push(table(base.registre.header, base.registre.rows));
children.push(new Paragraph({ spacing: { after: 160 }, children: [] }));
children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [run("Règles de mise à jour", { bold: true, size: 28 })] }));
children.push(...blocks(base.regles));

base.cas.forEach((c, index) => {
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [run(c.code + " : " + c.titre, { bold: true, size: 32 })] }));
  children.push(new Paragraph({ spacing: { after: 160 }, children: [run("Discipline : " + c.discipline + "   |   Statut : " + c.statut, { color: "55606E" })] }));
  c.sections.forEach((s, i) => {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, keepNext: true, children: [run((s.titre === "Historique" ? "" : (i + 1) + ". ") + s.titre, { bold: true, size: 26 })] }));
    children.push(...blocks(s.blocs));
  });
});
children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, pageBreakBefore: true, children: [run("Sources des normes citées", { bold: true, size: 28 })] }));
children.push(...blocks(base.sources));

const doc = new Document({
  creator: "MEDIC'S", title: base.titre,
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Title", name: "Title", basedOn: "Normal", next: "Normal", run: { font: FONT, size: 40, bold: true }, paragraph: { spacing: { before: 0, after: 120 }, keepNext: true } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 32, bold: true, color: "1D4ED8" }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 26, bold: true, color: "0F172A" }, paragraph: { spacing: { before: 240, after: 100 }, keepNext: true, outlineLevel: 1 } }
    ]
  },
  numbering: { config: [{ reference: "puces", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] }] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [run("MEDIC'S, base des cas cliniques, page ", { size: 18, color: "6B7280" }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 18, color: "6B7280" })] })] }) },
    children
  }]
});

Packer.toBuffer(doc).then((buffer) => { fs.writeFileSync(out, buffer); console.log("Écrit : " + out); });
