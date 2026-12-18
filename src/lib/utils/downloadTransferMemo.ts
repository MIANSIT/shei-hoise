import dayjs from "dayjs";
import { createMemoPdf, MEMO_DARK, MEMO_MARGIN, MEMO_MUTED, MEMO_RIGHT, MEMO_TABLE_STYLE } from "@/lib/pdf/memoPdf";
import type { TransferMemo, TransferMemoBranch } from "@/lib/queries/branches/types";
import { sanitizeFilename } from "@/lib/utils/printWindow";

const STATUS_LINE: Record<TransferMemo["status"], string> = {
  draft: "DRAFT: these goods have not been sent yet.",
  sent: "Sent. Count the goods on arrival, then mark them received in the dashboard.",
  received: "Received.",
};

/**
 * Builds the A4 memo that travels with stock moved between two branches, with signature lines for who sends,
 * carries and receives it, and downloads it. It also shows each product's MRP and, for people allowed to see costs, its TP, with totals.
 */
export async function downloadTransferMemo(memo: TransferMemo): Promise<void> {
  const { pdf, autoTable, write, block, header, tableEnd, signatures, pageNumbers } = await createMemoPdf();
  const date = (iso: string) => dayjs(iso).format("DD-MM-YYYY");
  const width = MEMO_RIGHT - MEMO_MARGIN;

  let y = header(memo.store, "TRANSFER MEMO", memo.number, date(memo.sentAt ?? memo.createdAt));

  const side = (label: string, branch: TransferMemoBranch, x: number) => {
    write(label, x, y, 8, "bold", MEMO_MUTED);
    write(branch.name, x, y + 5.5, 11, "bold");
    let next = y + 10.5;
    if (branch.address) next = block(branch.address, x, next, 80, 9);
    if (branch.phone) next = block(`Phone: ${branch.phone}`, x, next, 80, 9);
    return next;
  };
  y = Math.max(side("FROM BRANCH", memo.from, MEMO_MARGIN), side("TO BRANCH", memo.to, MEMO_MARGIN + 96));

  const units = memo.items.reduce((sum, i) => sum + i.quantity, 0);
  const money = (n: number | null) => (n === null ? "-" : n.toLocaleString("en-US", { maximumFractionDigits: 2 }));
  const totalOf = (price: (i: TransferMemo["items"][number]) => number | null) =>
    memo.items.reduce((sum, i) => sum + (price(i) ?? 0) * i.quantity, 0);
  const tpCol = memo.showTp;
  autoTable(pdf, {
    ...MEMO_TABLE_STYLE,
    startY: y + 3,
    head: [["#", "Product", "Qty sent", ...(tpCol ? ["TP each"] : []), "MRP each", "Received"]],
    // The last column is left blank to tick by hand, unless the line is already received.
    body: memo.items.map((i, index) => [
      String(index + 1),
      i.name,
      String(i.quantity),
      ...(tpCol ? [money(i.tp)] : []),
      money(i.mrp),
      i.receivedAt ? `${i.receivedQuantity ?? i.quantity} on ${date(i.receivedAt)}` : "",
    ]),
    foot: [["", "Total (qty · value)", String(units), ...(tpCol ? [money(totalOf((i) => i.tp))] : []), money(totalOf((i) => i.mrp)), ""]],
    columnStyles: tpCol
      ? { 0: { cellWidth: 8 }, 2: { cellWidth: 16 }, 3: { cellWidth: 20 }, 4: { cellWidth: 20 }, 5: { cellWidth: 34 } }
      : { 0: { cellWidth: 10 }, 2: { cellWidth: 20 }, 3: { cellWidth: 24 }, 4: { cellWidth: 36 } },
    didParseCell: (cell) => {
      if (cell.column.index >= 2) cell.cell.styles.halign = "right";
    },
  });
  y = tableEnd(y) + 8;

  // Keep the note and the signatures together on one page.
  if (y > 232) {
    pdf.addPage();
    y = 20;
  }
  if (memo.note) y = block(`Note: ${memo.note}`, MEMO_MARGIN, y, width, 9, MEMO_DARK) + 2;
  y = block(STATUS_LINE[memo.status], MEMO_MARGIN, y, width, 9);

  signatures(["Sent by", "Carried by", "Received by"], y + 28);
  pageNumbers(memo.number);
  pdf.save(sanitizeFilename(`transfer-memo-${memo.number}.pdf`));
}
