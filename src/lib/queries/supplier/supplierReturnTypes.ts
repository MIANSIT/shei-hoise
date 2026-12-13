/** One return in the list on the supplier bills page. */
export interface SupplierReturnSummary {
  id: string;
  /** Numbered per store: 1, 2, 3 ... */
  returnNo: number;
  /** YYYY-MM-DD */
  date: string;
  supplierName: string;
  units: number;
  total: number;
  /** The credit was deleted from the supplier's account afterwards. */
  creditRemoved: boolean;
}

/** What the printed Return Memo shows. */
export interface SupplierReturnMemo {
  returnNo: number;
  /** YYYY-MM-DD */
  date: string;
  note: string | null;
  total: number;
  store: { name: string; address: string | null; phone: string | null };
  branch: { name: string; address: string | null; phone: string | null } | null;
  supplier: { name: string; phone: string | null; address: string | null };
  items: { name: string; quantity: number; unitCredit: number }[];
}

/** The number as printed: SR-0001. */
export function formatReturnNo(returnNo: number): string {
  return `SR-${String(returnNo).padStart(4, "0")}`;
}
