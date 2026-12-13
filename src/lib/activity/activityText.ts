/**
 * Plain-words text for the Activity Log: action names, field names and values.
 * Each entry holds English and Bangla (the same inline pattern as the permission
 * catalog) so a log entry reads like a sentence, not like a database row.
 */

export type ActivityLang = "en" | "bn";

interface Text {
  readonly en: string;
  readonly bn: string;
}

const text = (en: string, bn: string): Text => ({ en, bn });

/** What happened, for every action the app logs itself. */
export const ACTION_TEXT: Readonly<Record<string, Text>> = {
  "auth.login": text("Logged in", "লগইন করেছেন"),
  "auth.login_failed": text("Failed login", "লগইন ব্যর্থ"),
  "auth.locked": text("Login locked", "লগইন লক হয়েছে"),
  "auth.password_changed": text("Changed own password", "নিজের পাসওয়ার্ড বদলেছেন"),
  "branch.enable": text("Turned on branches", "ব্রাঞ্চ চালু করেছেন"),
  "branch.create": text("Added a branch", "ব্রাঞ্চ যোগ করেছেন"),
  "branch.update": text("Updated a branch", "ব্রাঞ্চ আপডেট করেছেন"),
  "branch.reorder": text("Changed branch order", "ব্রাঞ্চের ক্রম বদলেছেন"),
  "branch.activate": text("Activated a branch", "ব্রাঞ্চ চালু করেছেন"),
  "branch.deactivate": text("Deactivated a branch", "ব্রাঞ্চ বন্ধ করেছেন"),
  "branch.delete": text("Deleted a branch", "ব্রাঞ্চ মুছেছেন"),
  "cod.add": text("Recorded a courier COD payout", "কুরিয়ারের COD পেমেন্ট জমা নিয়েছেন"),
  "customers.collect_payment": text("Collected a customer payment", "কাস্টমারের বকেয়া আদায় করেছেন"),
  "customers.edit_payment": text("Changed a customer payment", "কাস্টমারের পেমেন্ট বদলেছেন"),
  "expenses.add": text("Added an expense", "খরচ যোগ করেছেন"),
  "expenses.edit": text("Edited an expense", "খরচ এডিট করেছেন"),
  "investor.delete": text("Deleted an investor entry", "ইনভেস্টরের এন্ট্রি মুছেছেন"),
  "investor.pay_back": text("Paid back an investor", "ইনভেস্টরকে টাকা ফেরত দিয়েছেন"),
  "investor.person_delete": text("Deleted an investor", "ইনভেস্টর মুছেছেন"),
  "investor.profit_share": text("Paid an investor's profit share", "ইনভেস্টরকে লাভের অংশ দিয়েছেন"),
  "investor.share_percent": text("Set an investor's profit share", "ইনভেস্টরের লাভের অংশ ঠিক করেছেন"),
  "investor.starting_cash": text("Set the starting cash", "শুরুর ক্যাশ ঠিক করেছেন"),
  "memberships.add": text("Gave a customer a membership", "কাস্টমারকে মেম্বারশিপ দিয়েছেন"),
  "memberships.delete": text("Removed a membership", "মেম্বারশিপ সরিয়েছেন"),
  "memberships.edit": text("Changed a membership", "মেম্বারশিপ বদলেছেন"),
  "money.branch_transfer_cancel": text("Cancelled a money transfer between branches", "ব্রাঞ্চের মধ্যে টাকা পাঠানো বাতিল করেছেন"),
  "money.branch_transfer_receive": text("Received money from another branch", "অন্য ব্রাঞ্চ থেকে টাকা নিয়েছেন"),
  "money.branch_transfer_send": text("Sent money to another branch", "অন্য ব্রাঞ্চে টাকা পাঠিয়েছেন"),
  "money.month_close": text("Closed the month", "মাস বন্ধ করেছেন"),
  "money.month_reopen": text("Reopened a closed month", "বন্ধ মাস আবার খুলেছেন"),
  "money.partner_add": text("Added a partner", "পার্টনার যোগ করেছেন"),
  "money.refund": text("Refunded a customer", "কাস্টমারকে টাকা ফেরত দিয়েছেন"),
  "money.refund_delete": text("Deleted a refund", "রিফান্ড মুছেছেন"),
  "money.withdraw_delete": text("Deleted an owner withdrawal", "মালিকের টাকা তোলার এন্ট্রি মুছেছেন"),
  "orders.edit": text("Edited an order", "অর্ডার এডিট করেছেন"),
  "orders.move_branch": text("Moved an order to another branch", "অর্ডার অন্য ব্রাঞ্চে সরিয়েছেন"),
  "pos.add": text("Made a Quick Sale", "কুইক সেল করেছেন"),
  "register.add": text("Counted the cash register", "ক্যাশ রেজিস্টার গুনেছেন"),
  "role.create": text("Created a role", "রোল তৈরি করেছেন"),
  "role.update": text("Updated a role", "রোল আপডেট করেছেন"),
  "role.delete": text("Deleted a role", "রোল মুছেছেন"),
  "staff.create": text("Added a staff member", "স্টাফ যোগ করেছেন"),
  "staff.update": text("Updated a staff member", "স্টাফ আপডেট করেছেন"),
  "staff.deactivate": text("Deactivated a staff member", "স্টাফ বন্ধ করেছেন"),
  "staff.activate": text("Activated a staff member", "স্টাফ চালু করেছেন"),
  "staff.reset_password": text("Reset a staff password", "স্টাফের পাসওয়ার্ড রিসেট করেছেন"),
  "staff.force_logout": text("Logged a staff member out", "স্টাফকে লগআউট করিয়েছেন"),
  "staff.unlock": text("Unlocked a staff member", "স্টাফের লগইন খুলেছেন"),
  "stock.edit": text("Changed stock", "স্টক বদলেছেন"),
  "stock.purchase": text("Received stock from a supplier", "সাপ্লায়ার থেকে স্টক নিয়েছেন"),
  "stock.supplier": text("Changed a supplier", "সাপ্লায়ার বদলেছেন"),
  "stock.supplier_money": text("Recorded supplier money", "সাপ্লায়ারের টাকার হিসাব লিখেছেন"),
  "store.social_links_updated": text("Updated social links", "সোশ্যাল লিংক আপডেট করেছেন"),
  "store.whatsapp_updated": text("Updated WhatsApp chat settings", "হোয়াটসঅ্যাপ চ্যাট সেটিংস আপডেট করেছেন"),
  "transfers.add": text("Created a stock transfer", "স্টক ট্রান্সফার তৈরি করেছেন"),
  "transfers.delete": text("Cancelled a stock transfer", "স্টক ট্রান্সফার বাতিল করেছেন"),
  "transfers.receive": text("Received a stock transfer", "স্টক ট্রান্সফার গ্রহণ করেছেন"),
  "transfers.send": text("Sent a stock transfer", "স্টক ট্রান্সফার পাঠিয়েছেন"),
  "vendors.add": text("Added a vendor", "ভেন্ডর যোগ করেছেন"),
  "vendors.delete": text("Deleted a vendor", "ভেন্ডর মুছেছেন"),
  "vendors.edit": text("Edited a vendor", "ভেন্ডর এডিট করেছেন"),
};

export function actionText(action: string, lang: ActivityLang): string | null {
  return ACTION_TEXT[action]?.[lang] ?? null;
}

/** Field names that appear inside an entry's details. */
const FIELD_TEXT: Readonly<Record<string, Text>> = {
  supplier_id: text("Supplier", "সাপ্লায়ার"),
  items: text("Items", "পণ্যের সংখ্যা"),
  paid_amount: text("Paid now", "এখন দিয়েছেন"),
  purchase_date: text("Purchase date", "কেনার তারিখ"),
  due_date: text("Due date", "বাকির শেষ তারিখ"),
  amount: text("Amount", "পরিমাণ"),
  amounts: text("Amounts", "পরিমাণ"),
  total: text("Total", "মোট"),
  spend: text("Total spent", "মোট খরচ"),
  interest: text("Interest", "সুদ"),
  notes: text("Note", "নোট"),
  note: text("Note", "নোট"),
  date: text("Date", "তারিখ"),
  month: text("Month", "মাস"),
  kind: text("Type", "ধরন"),
  method: text("Method", "মাধ্যম"),
  to_method: text("Sent to", "যেখানে গেছে"),
  paid_from: text("Paid from", "যেখান থেকে দেওয়া"),
  parts: text("Payments", "পেমেন্ট"),
  payment_date: text("Payment date", "পেমেন্টের তারিখ"),
  refund_date: text("Refund date", "রিফান্ডের তারিখ"),
  withdrawal_date: text("Withdrawal date", "তোলার তারিখ"),
  transfer_date: text("Transfer date", "পাঠানোর তারিখ"),
  entry_date: text("Entry date", "এন্ট্রির তারিখ"),
  as_of_date: text("As of", "যে তারিখ পর্যন্ত"),
  period_start: text("Period from", "সময়কাল শুরু"),
  period_end: text("Period to", "সময়কাল শেষ"),
  profit_share_pct: text("Profit share (%)", "লাভের অংশ (%)"),
  product_count: text("Products", "পণ্যের সংখ্যা"),
  order_id: text("Order", "অর্ডার"),
  orders: text("Orders", "অর্ডার"),
  reopened_orders: text("Orders reopened", "যেসব অর্ডার আবার খোলা হয়েছে"),
  username: text("Username", "ইউজারনেম"),
  permissions: text("Permissions", "অনুমতি"),
  limits: text("Limits", "সীমা"),
  before: text("Before", "আগে"),
  after: text("After", "পরে"),
  changed: text("Changed", "যা বদলেছে"),
  deleted_record: text("Deleted record", "যা মুছেছে"),
  deleted_records: text("Deleted records", "যা মুছেছে"),
  name: text("Name", "নাম"),
  payment_method: text("Method", "মাধ্যম"),
  expense_date: text("Expense date", "খরচের তারিখ"),
  membership_number: text("Membership number", "মেম্বারশিপ নম্বর"),
  order_number: text("Order number", "অর্ডার নম্বর"),
  invoice_number: text("Invoice number", "ইনভয়েস নম্বর"),
  bill_no: text("Bill number", "বিল নম্বর"),
  type: text("Type", "ধরন"),
  title: text("Title", "শিরোনাম"),
  customer_id: text("Customer", "কাস্টমার"),
  plan_id: text("Membership level", "মেম্বারশিপ লেভেল"),
  phone: text("Phone", "ফোন"),
  email: text("Email", "ইমেইল"),
  description: text("Description", "বিবরণ"),
  category: text("Category", "ক্যাটাগরি"),
  quantity: text("Quantity", "পরিমাণ"),
  price: text("Price", "দাম"),
  status: text("Status", "অবস্থা"),
  is_active: text("Active", "চালু"),
  to_branch_id: text("To branch", "যে ব্রাঞ্চে"),
  from_branch_id: text("From branch", "যে ব্রাঞ্চ থেকে"),
  branch_id: text("Branch", "ব্রাঞ্চ"),
};

/** Keys whose number is an amount of money. */
export const MONEY_KEYS: ReadonlySet<string> = new Set([
  "amount",
  "amounts",
  "paid_amount",
  "total",
  "spend",
  "interest",
  "price",
  "bill_amount",
  "refund_amount",
]);

/** Keys holding a calendar date (YYYY-MM-DD). */
export function isDateKey(key: string): boolean {
  return key === "date" || key === "month" || key.endsWith("_date") || key.startsWith("period_");
}

/** Short words used as values. */
const VALUE_TEXT: Readonly<Record<string, Text>> = {
  cash: text("Cash", "নগদ"),
  bkash: text("bKash", "বিকাশ"),
  nagad: text("Nagad", "নগদ (Nagad)"),
  rocket: text("Rocket", "রকেট"),
  bank: text("Bank", "ব্যাংক"),
  card: text("Card", "কার্ড"),
  shop: text("Shop cash", "দোকানের ক্যাশ"),
  owner: text("Owner", "মালিক"),
  investor: text("Investor", "ইনভেস্টর"),
  loan: text("Loan", "লোন"),
  equity: text("Investment", "বিনিয়োগ"),
  true: text("Yes", "হ্যাঁ"),
  false: text("No", "না"),
};

export function fieldLabel(key: string, lang: ActivityLang): string {
  const known = FIELD_TEXT[key]?.[lang];
  if (known) return known;
  const spaced = key.replace(/_/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function valueWord(value: string, lang: ActivityLang): string | null {
  return VALUE_TEXT[value.toLowerCase()]?.[lang] ?? null;
}

export const YES_NO: Readonly<{ yes: Text; no: Text }> = {
  yes: text("Yes", "হ্যাঁ"),
  no: text("No", "না"),
};
