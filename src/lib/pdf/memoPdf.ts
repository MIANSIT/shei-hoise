import { enableBengaliText } from "@/lib/pdf/bengaliPdfText";
import { loadBengaliFontBrowser } from "@/lib/pdf/bengaliFontBrowser";

/** The page layout shared by the A4 memos that travel with goods (supplier return, stock transfer). */

type Rgb = [number, number, number];

export const MEMO_DARK: Rgb = [31, 41, 55];
export const MEMO_MUTED: Rgb = [107, 114, 128];
export const MEMO_LINE: Rgb = [209, 213, 219];
export const MEMO_MARGIN = 14;
export const MEMO_RIGHT = 210 - MEMO_MARGIN;

export const MEMO_TABLE_STYLE = {
  theme: "grid" as const,
  styles: { font: "helvetica", fontSize: 9.5, textColor: MEMO_DARK, lineColor: MEMO_LINE, lineWidth: 0.2, cellPadding: 2.4 },
  headStyles: { fillColor: [243, 244, 246] as Rgb, textColor: MEMO_DARK, fontStyle: "bold" as const },
  footStyles: { fillColor: [243, 244, 246] as Rgb, textColor: MEMO_DARK, fontStyle: "bold" as const },
  showFoot: "lastPage" as const,
  margin: { left: MEMO_MARGIN, right: MEMO_MARGIN, bottom: 18 },
};

/** A new A4 document that prints Bangla correctly, with the helpers a memo needs. */
export async function createMemoPdf() {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  enableBengaliText(pdf, await loadBengaliFontBrowser());

  const write = (text: string, x: number, y: number, size: number, style: "normal" | "bold" = "normal", color: Rgb = MEMO_DARK, align: "left" | "right" = "left") => {
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    pdf.text(text, x, y, { align });
  };

  /** Writes text wrapped to a width and returns where the next line starts. */
  const block = (text: string, x: number, y: number, width: number, size: number, color: Rgb = MEMO_MUTED) => {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(text, width) as string[];
    lines.forEach((line, i) => write(line, x, y + i * 4.6, size, "normal", color));
    return y + lines.length * 4.6;
  };

  /**
   * The shop on the left; the memo's title, number and date on the right; then a rule.
   * @returns where the content below starts
   */
  const header = (shop: { name: string; address: string | null; phone: string | null }, title: string, number: string, date: string) => {
    let y = 18;
    write(shop.name, MEMO_MARGIN, y, 15, "bold");
    y += 6;
    if (shop.address) y = block(shop.address, MEMO_MARGIN, y, 100, 9);
    if (shop.phone) y = block(`Phone: ${shop.phone}`, MEMO_MARGIN, y, 100, 9);

    write(title, MEMO_RIGHT, 18, 15, "bold", MEMO_DARK, "right");
    write(`No: ${number}`, MEMO_RIGHT, 25, 10, "bold", MEMO_DARK, "right");
    write(`Date: ${date}`, MEMO_RIGHT, 30, 10, "normal", MEMO_DARK, "right");

    const rule = Math.max(y, 32) + 2;
    pdf.setDrawColor(...MEMO_LINE);
    pdf.line(MEMO_MARGIN, rule, MEMO_RIGHT, rule);
    return rule + 7;
  };

  /** Where the last table ended. */
  const tableEnd = (fallback: number) => (pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallback;

  /** Signature lines with room for a name and date, spread across the page. */
  const signatures = (labels: string[], y: number) => {
    const gap = 12;
    const width = Math.min(70, (MEMO_RIGHT - MEMO_MARGIN - gap * (labels.length - 1)) / labels.length);
    const step = labels.length > 1 ? (MEMO_RIGHT - MEMO_MARGIN - width) / (labels.length - 1) : 0;
    labels.forEach((label, i) => {
      const x = MEMO_MARGIN + step * i;
      pdf.setDrawColor(...MEMO_DARK);
      pdf.line(x, y, x + width, y);
      write(label, x, y + 5, 9.5, "bold");
      write("Name:", x, y + 12, 9, "normal", MEMO_MUTED);
      write("Date:", x, y + 19, 9, "normal", MEMO_MUTED);
    });
  };

  const pageNumbers = (number: string) => {
    const pages = pdf.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      pdf.setPage(i);
      write(`${number} · Page ${i} of ${pages}`, MEMO_RIGHT, 290, 8, "normal", MEMO_MUTED, "right");
    }
  };

  return { pdf, autoTable, write, block, header, tableEnd, signatures, pageNumbers };
}
