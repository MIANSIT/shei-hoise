/**
 * Plain spreadsheet download (rows in, .xlsx file out), built on exceljs.
 *
 * Replaces the `xlsx` (SheetJS) package, which has open high-severity
 * advisories and no patched release on npm. exceljs is already used for the
 * styled sales report (exportSalesReport.ts); this is the plain-table version.
 * Browser-only.
 */

type ExcelJSNamespace = typeof import("exceljs");

export type XlsxCell = string | number | boolean | null | undefined;

interface DownloadXlsxOptions {
  sheetName: string;
  rows: readonly (readonly XlsxCell[])[];
  /** File name including the .xlsx extension. */
  filename: string;
  /** Column widths in characters, left to right. */
  columnWidths?: readonly number[];
}

async function loadExcelJS(): Promise<ExcelJSNamespace> {
  // The package's main entry targets Node (pulls in `fs`); the dist bundle is
  // the browser build. It ships no declaration file of its own, so it is
  // re-typed from the main entry's types — same approach as exportSalesReport.ts.
  // @ts-expect-error -- dist bundle has no .d.ts; re-typed via the cast below
  const mod = (await import("exceljs/dist/exceljs.min.js")) as unknown as {
    default?: ExcelJSNamespace;
  } & ExcelJSNamespace;
  return mod.default ?? mod;
}

/** Builds a one-sheet workbook from `rows` and starts the browser download. */
export async function downloadXlsx({ sheetName, rows, filename, columnWidths }: DownloadXlsxOptions): Promise<void> {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  // Excel limits sheet names to 31 characters.
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));

  for (const row of rows) {
    sheet.addRow(row.map((cell) => (cell === undefined ? null : cell)));
  }
  columnWidths?.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
