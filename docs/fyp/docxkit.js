/**
 * Shared builders for the FYP SRS and SDS documents.
 *
 * Page setup and typography are taken from the supplied templates: A4
 * (11906 x 16838 DXA), 1" margins, Arial, with the SRS's stated convention of
 * 12 pt headings and 10 pt body text.
 */
const fs = require("node:fs");
const path = require("node:path");
const d = require("docx");

const CONTENT_W = 11906 - 2880; // page width minus both 1" margins, in DXA
const FONT = "Arial";

/** Heading styles must each declare font, spacing and keepNext explicitly. */
const styles = {
  default: {
    document: { run: { font: FONT, size: 20 }, paragraph: { spacing: { after: 120, line: 276 } } },
    title: {
      run: { font: FONT, size: 48, bold: true },
      paragraph: { spacing: { before: 0, after: 160 }, alignment: d.AlignmentType.CENTER },
    },
    heading1: {
      run: { font: FONT, size: 28, bold: true, color: "1A2A44" },
      paragraph: { spacing: { before: 320, after: 140 }, keepNext: true },
    },
    heading2: {
      run: { font: FONT, size: 24, bold: true, color: "1A2A44" },
      paragraph: { spacing: { before: 240, after: 110 }, keepNext: true },
    },
    heading3: {
      run: { font: FONT, size: 22, bold: true, color: "33425E" },
      paragraph: { spacing: { before: 200, after: 90 }, keepNext: true },
    },
    heading4: {
      run: { font: FONT, size: 20, bold: true, italics: true, color: "33425E" },
      paragraph: { spacing: { before: 160, after: 80 }, keepNext: true },
    },
  },
  paragraphStyles: [
    { id: "Caption", name: "Caption", basedOn: "Normal", next: "Normal",
      run: { font: FONT, size: 17, italics: true, color: "555F72" },
      paragraph: { spacing: { before: 60, after: 220 }, alignment: d.AlignmentType.CENTER } },
    { id: "TableHead", name: "TableHead", basedOn: "Normal",
      run: { font: FONT, size: 18, bold: true },
      paragraph: { spacing: { before: 40, after: 40 } } },
    { id: "TableCell", name: "TableCell", basedOn: "Normal",
      run: { font: FONT, size: 18 },
      paragraph: { spacing: { before: 40, after: 40 } } },
    { id: "Mono", name: "Mono", basedOn: "Normal",
      run: { font: "Consolas", size: 17 },
      paragraph: { spacing: { before: 40, after: 40 } } },
  ],
};

const numbering = {
  config: [
    { reference: "bullets", levels: [
      { level: 0, format: d.LevelFormat.BULLET, text: "\u2022", alignment: d.AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 360, hanging: 240 } }, run: { font: FONT } } },
      { level: 1, format: d.LevelFormat.BULLET, text: "\u2013", alignment: d.AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 720, hanging: 240 } }, run: { font: FONT } } },
    ] },
    { reference: "steps", levels: [
      { level: 0, format: d.LevelFormat.DECIMAL, text: "%1.", alignment: d.AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 400, hanging: 260 } } } },
    ] },
  ],
};

// ---------------------------------------------------------------- blocks
const P = (text, opts = {}) =>
  new d.Paragraph({
    spacing: { after: opts.after ?? 120 },
    alignment: opts.center ? d.AlignmentType.CENTER : undefined,
    indent: opts.indent ? { left: opts.indent } : undefined,
    children: runs(text, opts),
  });

/** `**bold**` and `` `mono` `` are honoured inside body text. */
function runs(text, opts = {}) {
  const out = [];
  for (const part of String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g)) {
    if (!part) continue;
    if (part.startsWith("**")) out.push(new d.TextRun({ text: part.slice(2, -2), bold: true, size: opts.size ?? 20, font: FONT }));
    else if (part.startsWith("`")) out.push(new d.TextRun({ text: part.slice(1, -1), font: "Consolas", size: (opts.size ?? 20) - 2 }));
    else out.push(new d.TextRun({ text: part, size: opts.size ?? 20, font: FONT, italics: opts.italics }));
  }
  return out;
}

const H = (text, level) =>
  new d.Paragraph({ heading: [null, d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2,
                              d.HeadingLevel.HEADING_3, d.HeadingLevel.HEADING_4][level],
                    children: runs(text, { size: [0, 28, 24, 22, 20][level] }) });

const H1 = (t) => H(t, 1), H2 = (t) => H(t, 2), H3 = (t) => H(t, 3), H4 = (t) => H(t, 4);

const BULLETS = (items, level = 0) =>
  items.map((t) => new d.Paragraph({ numbering: { reference: "bullets", level }, spacing: { after: 60 },
                                     children: runs(t) }));

const STEPS = (items) =>
  items.map((t) => new d.Paragraph({ numbering: { reference: "steps", level: 0 }, spacing: { after: 60 },
                                     children: runs(t) }));

const CAPTION = (t) => new d.Paragraph({ style: "Caption", children: runs(t, { size: 17 }) });

/**
 * A caption whose number is a Word SEQ field, so "References > Table of
 * Figures" (and the LISTOF helper below) can build a real list with page
 * numbers. `label` is the SEQ sequence name, e.g. "Figure" or "Table".
 */
function SEQCAPTION(label, text, { left = false } = {}) {
  return new d.Paragraph({
    style: "Caption",
    alignment: left ? d.AlignmentType.LEFT : d.AlignmentType.CENTER,
    spacing: left ? { before: 160, after: 60 } : { before: 60, after: 220 },
    children: [
      new d.TextRun({ text: `${label} `, size: 17, italics: true, color: "555F72", font: FONT }),
      new d.SequentialIdentifier(label),
      new d.TextRun({ text: `: ${text}`, size: 17, italics: true, color: "555F72", font: FONT }),
    ],
  });
}

/** A figure sized to the text column, with an auto-numbered caption under it. */
function SEQFIGURE(file, caption, maxWidthPt = 430) {
  const buf = fs.readFileSync(file);
  const { width, height } = pngSize(buf);
  const w = Math.min(maxWidthPt, width * 0.75);
  return [
    new d.Paragraph({
      alignment: d.AlignmentType.CENTER,
      spacing: { before: 140, after: 40 },
      children: [new d.ImageRun({ type: "png", data: buf,
                                  transformation: { width: w, height: (height / width) * w } })],
    }),
    SEQCAPTION("Figure", caption),
  ];
}

/** Auto-generated "List of Figures" / "List of Tables" from the SEQ captions. */
// captionLabel emits the  switch, which lists captions *without* their label and
// number. Word's own "Insert Table of Figures" writes \c, which keys off the SEQ
// field and keeps "Figure 1: ..." in the entry. \c is what we want.
const LISTOF = (label) => new d.TableOfContents(`List of ${label}s`,
  { captionLabelIncludingNumbers: label, hyperlink: true });

/**
 * Tables need a width on the table and on every cell, both in DXA, or they
 * render inconsistently outside Word.
 */
function TABLE(header, rows, widths) {
  const cols = widths ? scale(widths) : even(header.length);
  const cell = (text, w, head) =>
    new d.TableCell({
      width: { size: w, type: d.WidthType.DXA },
      shading: head ? { type: d.ShadingType.CLEAR, fill: "E8EDF5", color: "auto" } : undefined,
      margins: { top: 60, bottom: 60, left: 110, right: 110 },
      children: String(text).split("\n").map((line) =>
        new d.Paragraph({ style: head ? "TableHead" : "TableCell", children: runs(line, { size: 18 }) })),
    });
  return new d.Table({
    width: { size: CONTENT_W, type: d.WidthType.DXA },
    columnWidths: cols,
    rows: [
      ...(header ? [new d.TableRow({ tableHeader: true, children: header.map((h, i) => cell(h, cols[i], true)) })] : []),
      ...rows.map((r) => new d.TableRow({ children: r.map((v, i) => cell(v, cols[i], false)) })),
    ],
  });
}

const even = (n) => Array.from({ length: n }, (_, i) =>
  Math.floor(CONTENT_W / n) + (i === 0 ? CONTENT_W - Math.floor(CONTENT_W / n) * n : 0));

const scale = (w) => {
  const total = w.reduce((a, b) => a + b, 0);
  const out = w.map((x) => Math.floor((x / total) * CONTENT_W));
  out[0] += CONTENT_W - out.reduce((a, b) => a + b, 0);
  return out;
};

/** A figure plus its numbered caption, scaled to fit the text column. */
function FIGURE(file, caption, maxWidthPt = 430) {
  const buf = fs.readFileSync(file);
  const { width, height } = pngSize(buf);
  const w = Math.min(maxWidthPt, width * 0.75);
  return [
    new d.Paragraph({
      alignment: d.AlignmentType.CENTER,
      spacing: { before: 140, after: 40 },
      children: [new d.ImageRun({ type: "png", data: buf,
                                  transformation: { width: w, height: (height / width) * w } })],
    }),
    CAPTION(caption),
  ];
}

/** The university crest, centred, at the exact size the FYP template uses. */
function LOGO(file = path.join(__dirname, "figures", "nu_logo.png")) {
  return new d.Paragraph({
    alignment: d.AlignmentType.CENTER,
    spacing: { before: 0, after: 200 },
    children: [new d.ImageRun({ type: "png", data: fs.readFileSync(file),
                                transformation: { width: 110, height: 107 } })],
  });
}

function pngSize(buf) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const PAGEBREAK = () => new d.Paragraph({ children: [new d.PageBreak()] });

const RULE = () => new d.Paragraph({
  spacing: { before: 80, after: 160 },
  border: { bottom: { style: d.BorderStyle.SINGLE, size: 6, color: "C3CBD9", space: 1 } },
  children: [],
});

const TOC = () => new d.TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-3" });

function buildDoc({ title, sections, footerText }) {
  return new d.Document({
    styles, numbering,
    features: { updateFields: true },  // prompts Word to build the TOC on open
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 },
                            margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } },
      footers: { default: new d.Footer({ children: [new d.Paragraph({
        alignment: d.AlignmentType.CENTER,
        children: [new d.TextRun({ text: `${footerText}    |    `, size: 16, color: "70798C", font: FONT }),
                   new d.TextRun({ children: [d.PageNumber.CURRENT], size: 16, color: "70798C", font: FONT }),
                   new d.TextRun({ text: " of ", size: 16, color: "70798C", font: FONT }),
                   new d.TextRun({ children: [d.PageNumber.TOTAL_PAGES], size: 16, color: "70798C", font: FONT })],
      })] }) },
      children: sections,
    }],
  });
}

/**
 * A document in several sections, so the front matter can be numbered in roman
 * numerals and the body restart at 1, as the Final Report template requires.
 * Each entry: { children, numbering: false | { start, format }, footerText }.
 */
function buildMultiDoc({ sections }) {
  const page = { size: { width: 11906, height: 16838 },
                 margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } };
  const foot = (text, numbered) => new d.Footer({ children: [new d.Paragraph({
    alignment: d.AlignmentType.CENTER,
    children: numbered
      ? [new d.TextRun({ text: `${text}    |    `, size: 16, color: "70798C", font: FONT }),
         new d.TextRun({ children: [d.PageNumber.CURRENT], size: 16, color: "70798C", font: FONT })]
      : [new d.TextRun({ text, size: 16, color: "70798C", font: FONT })],
  })] });
  return new d.Document({
    styles, numbering,
    features: { updateFields: true },
    sections: sections.map((s) => ({
      properties: {
        page: s.numbering
          ? { ...page, pageNumbers: { start: s.numbering.start, formatType: s.numbering.format } }
          : page,
      },
      footers: { default: foot(s.footerText ?? "", Boolean(s.numbering)) },
      children: s.children,
    })),
  });
}

async function write(doc, out) {
  const buf = await d.Packer.toBuffer(doc);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buf);
  return { out, bytes: buf.length };
}

module.exports = { d, P, H1, H2, H3, H4, BULLETS, STEPS, TABLE, FIGURE, CAPTION, LOGO,
                   SEQCAPTION, SEQFIGURE, LISTOF, PAGEBREAK, RULE, TOC,
                   buildDoc, buildMultiDoc, write, runs, CONTENT_W, FONT };
