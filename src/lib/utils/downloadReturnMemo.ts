import dayjs from "dayjs";
import { createMemoPdf, MEMO_DARK, MEMO_MARGIN, MEMO_MUTED, MEMO_RIGHT, MEMO_TABLE_STYLE } from "@/lib/pdf/memoPdf";
import { formatReturnNo, type SupplierReturnMemo } from "@/lib/queries/supplier/supplierReturnTypes";
import { sanitizeFilename } from "@/lib/utils/printWindow";

/**
 * Builds the A4 Return Memo that goes with goods sent back to a supplier, with a signature line for each side,
 * and downloads it.
 */
export async function downloadReturnMemo(memo: SupplierReturnMemo, currencySymbol: string): Promise<void> {
  const { pdf, autoTable, write, block, header, tableEnd, signatures, pageNumbers } = await createMemoPdf();
  const money = (v: number) => `${currencySymbol}${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const number = formatReturnNo(memo.returnNo);
  const width = MEMO_RIGHT - MEMO_MARGIN;

  // The shop, as on its invoices: a branch prints its own address and phone when it has them.
  let y = header(
    {
      name: memo.branch ? `${memo.store.name} — ${memo.branch.name}` : memo.store.name,
      address: memo.branch?.address || memo.store.address,
      phone: memo.branch?.phone || memo.store.phone,
    },
    "RETURN MEMO",
    number,
    dayjs(memo.date).format("DD-MM-YYYY"),
  );

  write("RETURNED TO (SUPPLIER)", MEMO_MARGIN, y, 8, "bold", MEMO_MUTED);
  y += 5.5;
  write(memo.supplier.name, MEMO_MARGIN, y, 11, "bold");
  y += 5;
  if (memo.supplier.address) y = block(memo.supplier.address, MEMO_MARGIN, y, 130, 9);
  if (memo.supplier.phone) y = block(`Phone: ${memo.supplier.phone}`, MEMO_MARGIN, y, 130, 9);

  const units = memo.items.reduce((sum, i) => sum + i.quantity, 0);
  autoTable(pdf, {
    ...MEMO_TABLE_STYLE,
    startY: y + 3,
    head: [["#", "Product", "Qty", "Price per unit", "Amount"]],
    body: memo.items.map((i, index) => [String(index + 1), i.name, String(i.quantity), money(i.unitCredit), money(Math.round(i.quantity * i.unitCredit * 100) / 100)]),
    foot: [["", "Total", String(units), "", money(memo.total)]],
    columnStyles: { 0: { cellWidth: 10 }, 2: { cellWidth: 16 }, 3: { cellWidth: 32 }, 4: { cellWidth: 34 } },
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
  y = block("These goods were returned to the supplier. The total above is credited against the shop's account with the supplier. No money was paid.", MEMO_MARGIN, y, width, 9);

  signatures(["Returned by (shop)", "Received by (supplier)"], y + 28);
  pageNumbers(number);
  pdf.save(sanitizeFilename(`return-memo-${number}-${memo.supplier.name}.pdf`));
}
