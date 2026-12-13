import { valueWord, type ActivityLang } from "@/lib/activity/activityText";

/**
 * Activity entries are saved with a finished English sentence ("Received stock ৳6000").
 * This turns the common sentences into Bangla when the page is in Bangla, and writes
 * digits in Bangla numerals. It works on old entries too, because it reads only the
 * saved sentence. Anything it doesn't recognise is shown as saved.
 */

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

function bnDigits(value: string): string {
  return value.replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

type Groups = readonly string[];
type Rule = readonly [RegExp, (g: Groups) => string];

/** "bkash" -> "বিকাশ", "cash" -> "নগদ"; other words are left alone. */
const word = (value: string): string => valueWord(value, "bn") ?? value;

const RULES: readonly Rule[] = [
  [/^Logged in$/, () => "লগইন করেছেন"],
  [/^Changed own password$/, () => "নিজের পাসওয়ার্ড বদলেছেন"],
  [/^Updated social links \((\d+)\)$/, (g) => `সোশ্যাল লিংক আপডেট করেছেন (${g[1]}টি)`],
  [/^Updated WhatsApp chat settings$/, () => "হোয়াটসঅ্যাপ চ্যাট সেটিংস আপডেট করেছেন"],
  [/^Turned off WhatsApp chat$/, () => "হোয়াটসঅ্যাপ চ্যাট বন্ধ করেছেন"],

  // Branches
  [/^Turned on branches; first branch "(.+)"$/, (g) => `ব্রাঞ্চ চালু করেছেন; প্রথম ব্রাঞ্চ "${g[1]}"`],
  [/^Updated branch (.+)$/, (g) => `ব্রাঞ্চ আপডেট: ${g[1]}`],
  [/^Added branch (.+)$/, (g) => `ব্রাঞ্চ যোগ: ${g[1]}`],
  [/^Changed branch priority$/, () => "ব্রাঞ্চের ক্রম বদলেছেন"],
  [/^Activated branch (.+)$/, (g) => `ব্রাঞ্চ চালু: ${g[1]}`],
  [/^Deactivated branch (.+)$/, (g) => `ব্রাঞ্চ বন্ধ: ${g[1]}`],
  [/^Deleted branch (.+)$/, (g) => `ব্রাঞ্চ মুছেছেন: ${g[1]}`],

  // Stock transfers
  [/^Edited draft transfer (\S+) \((\d+) products?\)$/, (g) => `ট্রান্সফার ${g[1]} (ড্রাফট) এডিট করেছেন (${g[2]}টি পণ্য)`],
  [/^Created transfer (\S+) \((\d+) products?\)$/, (g) => `ট্রান্সফার ${g[1]} তৈরি করেছেন (${g[2]}টি পণ্য)`],
  [/^Sent transfer (\S+)$/, (g) => `ট্রান্সফার ${g[1]} পাঠিয়েছেন`],
  [/^Received transfer (\S+)$/, (g) => `ট্রান্সফার ${g[1]} গ্রহণ করেছেন`],
  [/^Cancelled transfer (\S+)$/, (g) => `ট্রান্সফার ${g[1]} বাতিল করেছেন`],
  [/^Cancelled (.+) from transfer (\S+)$/, (g) => `ট্রান্সফার ${g[2]} থেকে ${g[1]} বাতিল করেছেন`],
  [/^Received (\d+) products? of transfer (\S+)$/, (g) => `ট্রান্সফার ${g[2]}-এর ${g[1]}টি পণ্য গ্রহণ করেছেন`],
  [
    /^(.+) on (\S+): received (\d+) of (\d+), (\d+) returned to the sending branch$/,
    (g) => `${g[2]}-এ ${g[1]}: ${g[4]}টির মধ্যে ${g[3]}টি গ্রহণ, ${g[5]}টি প্রেরক ব্রাঞ্চে ফেরত`,
  ],

  // Customer payments, refunds
  [/^Collected ৳([\d,.]+) \((.+)\)$/, (g) => `৳${g[1]} আদায় করেছেন (${word(g[2])})`],
  [
    /^Edited due payment ৳([\d,.]+): (\S+) (\S+) → (\S+) (\S+)$/,
    (g) => `বকেয়া পেমেন্ট এডিট ৳${g[1]}: ${word(g[2])} ${g[3]} → ${word(g[4])} ${g[5]}`,
  ],
  [/^Deleted due payment ৳([\d,.]+) \((.+), (\S+)\)$/, (g) => `বকেয়া পেমেন্ট মুছেছেন ৳${g[1]} (${word(g[2])}, ${g[3]})`],
  [/^Refunded ৳([\d,.]+) \((.+)\)$/, (g) => `৳${g[1]} ফেরত দিয়েছেন (${word(g[2])})`],
  [/^Deleted refund of ৳([\d,.]+) \((.+)\)$/, (g) => `৳${g[1]}-এর রিফান্ড মুছেছেন (${word(g[2])})`],

  // Money
  [/^Sent ৳([\d,.]+) \((.+)\) from (.+) to (.+)$/, (g) => `${g[3]} থেকে ${g[4]}-এ ৳${g[1]} পাঠিয়েছেন (${word(g[2])})`],
  [/^Confirmed ৳([\d,.]+) received \((.+)\)$/, (g) => `৳${g[1]} পাওয়া নিশ্চিত করেছেন (${word(g[2])})`],
  [/^Cancelled a transfer of ৳([\d,.]+)$/, (g) => `৳${g[1]}-এর ট্রান্সফার বাতিল করেছেন`],
  [/^Starting cash saved as of (\S+)$/, (g) => `${g[1]} পর্যন্ত শুরুর ক্যাশ সেভ করেছেন`],
  [/^Closed the month (\S+) to (\S+)$/, (g) => `মাস বন্ধ করেছেন: ${g[1]} থেকে ${g[2]}`],
  [/^Reopened the month (\S+) to (\S+)$/, (g) => `মাস আবার খুলেছেন: ${g[1]} থেকে ${g[2]}`],
  [/^Deleted withdrawal of ৳([\d,.]+) \((.+)\)$/, (g) => `৳${g[1]} তোলার এন্ট্রি মুছেছেন (${word(g[2])})`],
  [/^Added (owner|investor) (.+)$/, (g) => `${g[1] === "owner" ? "মালিক" : "ইনভেস্টর"} যোগ করেছেন: ${g[2]}`],
  [
    /^Paid (.+) back ৳([\d,.]+) \((loan|investment)\) from the Investor account(?:, of which interest ৳([\d,.]+))?.*$/,
    (g) =>
      `${g[1]}-কে ৳${g[2]} ফেরত দিয়েছেন (${g[3] === "loan" ? "লোন" : "বিনিয়োগ"}), ইনভেস্টর অ্যাকাউন্ট থেকে${g[4] ? `; এর মধ্যে সুদ ৳${g[4]}` : ""}`,
  ],
  [
    /^Paid (.+) a profit share of ৳([\d,.]+) for (\S+) from the Investor account$/,
    (g) => `${g[1]}-কে ${g[3]} মাসের লাভের অংশ ৳${g[2]} দিয়েছেন, ইনভেস্টর অ্যাকাউন্ট থেকে`,
  ],
  [/^Deleted an investor entry of ৳([\d,.]+) \((.+)\)$/, (g) => `ইনভেস্টরের ৳${g[1]}-এর এন্ট্রি মুছেছেন (${g[2]})`],
  [/^Changed (.+)'s profit share to ([\d.]+)% from (\S+)$/, (g) => `${g[1]}-এর লাভের অংশ ${g[3]} থেকে ${g[2]}% করেছেন`],
  [/^Deleted (.+) from the investor list$/, (g) => `ইনভেস্টর তালিকা থেকে ${g[1]}-কে মুছেছেন`],

  // Memberships
  [/^Membership (\S+) moved up to (.+) \(total shopping reached (.+)\)$/, (g) => `মেম্বারশিপ ${g[1]} উন্নীত হয়ে ${g[2]} (মোট কেনা ${g[3]})`],
  [/^Membership (\S+) \((.+)\) given automatically: total shopping reached (.+)$/, (g) => `মেম্বারশিপ ${g[1]} (${g[2]}) নিজে থেকে দেওয়া হয়েছে: মোট কেনা ${g[3]}`],
  [/^Uploaded a new membership card picture$/, () => "মেম্বারশিপ কার্ডের নতুন ছবি আপলোড করেছেন"],
  [/^Changed the membership card boxes$/, () => "মেম্বারশিপ কার্ডের ঘর বদলেছেন"],
  [/^Changed the membership welcome email$/, () => "মেম্বারশিপের স্বাগত ইমেইল বদলেছেন"],
  [/^Added membership level (.+)$/, (g) => `মেম্বারশিপ লেভেল যোগ করেছেন: ${g[1]}`],
  [/^Updated membership level (.+)$/, (g) => `মেম্বারশিপ লেভেল আপডেট করেছেন: ${g[1]}`],
  [/^Deleted membership level (.+)$/, (g) => `মেম্বারশিপ লেভেল মুছেছেন: ${g[1]}`],
  [/^Gave membership (\S+)$/, (g) => `মেম্বারশিপ ${g[1]} দিয়েছেন`],
  [/^Updated membership (\S+)$/, (g) => `মেম্বারশিপ ${g[1]} আপডেট করেছেন`],
  [/^Removed membership (\S+)$/, (g) => `মেম্বারশিপ ${g[1]} সরিয়েছেন`],
  [/^Checked customers for automatic memberships: (\d+) given$/, (g) => `নিজে থেকে মেম্বারশিপ দেওয়ার জন্য কাস্টমার দেখেছেন: ${g[1]}জনকে দেওয়া হয়েছে`],

  // Orders and sales
  [/^Return \/ exchange #(\S+) of #(\S+) · ৳([\d,.]+)$/, (g) => `রিটার্ন / এক্সচেঞ্জ #${g[1]} (অর্ডার #${g[2]}-এর) · ৳${g[3]}`],
  [/^(Quick Sale|Order) #(\S+) · ৳([\d,.]+)(.*)$/, (g) => `${g[1] === "Order" ? "অর্ডার" : "কুইক সেল"} #${g[2]} · ৳${g[3]}${g[4]}`],
  [/^Order assignment: automatic$/, () => "অর্ডার বণ্টন: নিজে থেকে"],
  [/^Order assignment: confirm each order$/, () => "অর্ডার বণ্টন: প্রতিটি অর্ডার নিশ্চিত করে"],
  [/^Recorded COD settlement of ৳([\d,.]+) for (\d+) orders?$/, (g) => `${g[2]}টি অর্ডারের COD পেমেন্ট ৳${g[1]} জমা নিয়েছেন`],
  [/^Set the cost of (.+) on order (\S+) to ৳([\d,.]+)$/, (g) => `অর্ডার ${g[2]}-এ ${g[1]}-এর ক্রয়মূল্য ৳${g[3]} করেছেন`],
  [/^Opening cash for (\S+): ৳([\d,.]+)$/, (g) => `${g[1]}-এর শুরুর ক্যাশ: ৳${g[2]}`],

  // Staff and roles
  [/^Added (.+) \((.+)\)$/, (g) => `স্টাফ যোগ করেছেন: ${g[1]} (${g[2]})`],
  [/^Reset password for (.+)$/, (g) => `${g[1]}-এর পাসওয়ার্ড রিসেট করেছেন`],
  [/^Logged (.+) out everywhere$/, (g) => `${g[1]}-কে সব জায়গা থেকে লগআউট করিয়েছেন`],
  [/^Unlocked (.+)$/, (g) => `${g[1]}-এর লগইন খুলেছেন`],
  [/^Activated (.+)$/, (g) => `${g[1]}-কে চালু করেছেন`],
  [/^Deactivated (.+)$/, (g) => `${g[1]}-কে বন্ধ করেছেন`],
  [/^Created role (.+)$/, (g) => `রোল তৈরি করেছেন: ${g[1]}`],
  [/^Updated role (.+)$/, (g) => `রোল আপডেট করেছেন: ${g[1]}`],
  [/^Deleted role (.+)$/, (g) => `রোল মুছেছেন: ${g[1]}`],

  // Suppliers and stock
  [/^Saved a draft order of ৳([\d,.]+) \((\d+) products?\)$/, (g) => `৳${g[1]}-এর ড্রাফট অর্ডার সেভ করেছেন (${g[2]}টি পণ্য)`],
  [/^Received stock ৳([\d,.]+)(?: · bill (.+))?$/, (g) => `স্টক নিয়েছেন ৳${g[1]}${g[2] ? ` · বিল ${g[2]}` : ""}`],
  [/^Attached a photo to a supplier bill$/, () => "সাপ্লায়ারের বিলে ছবি যোগ করেছেন"],
  [/^(Bill|Payment) ৳([\d,.]+) — (.+)$/, (g) => `${g[1] === "Bill" ? "বিল" : "পেমেন্ট"} ৳${g[2]} — ${g[3]}`],
  [/^Payment ৳([\d,.]+) in (\d+) parts — (.+)$/, (g) => `পেমেন্ট ৳${g[1]} (${g[2]} ভাগে) — ${g[3]}`],
  [/^Deleted (bill|payment) of ৳([\d,.]+)$/, (g) => `${g[1] === "bill" ? "বিল" : "পেমেন্ট"} মুছেছেন ৳${g[2]}`],
  [/^Returned goods to (.+) \((.+)\): credit ৳([\d,.]+)$/, (g) => `${g[1]}-কে মাল ফেরত দিয়েছেন (${g[2]}): ক্রেডিট ৳${g[3]}`],
  [/^Added supplier (.+)$/, (g) => `সাপ্লায়ার যোগ করেছেন: ${g[1]}`],
  [/^Updated supplier (.+)$/, (g) => `সাপ্লায়ার আপডেট করেছেন: ${g[1]}`],
  [/^Deleted supplier (.+)$/, (g) => `সাপ্লায়ার মুছেছেন: ${g[1]}`],
  [/^Set supplier to (.+) for (\d+) products?$/, (g) => `${g[2]}টি পণ্যের সাপ্লায়ার ${g[1]} করেছেন`],

  // Vendors
  [/^Added vendor (.*)$/, (g) => `ভেন্ডর যোগ করেছেন: ${g[1]}`],
  [/^Vendor payment ৳([\d,.]+) \((.+)\)$/, (g) => `ভেন্ডরের পেমেন্ট ৳${g[1]} (${word(g[2])})`],
  [/^Changed the delivery charge of (\S+) from ৳([\d,.]+) to ৳([\d,.]+)$/, (g) => `${g[1]}-এর ডেলিভারি চার্জ ৳${g[2]} থেকে ৳${g[3]} করেছেন`],
  [/^Deleted vendor settlement$/, () => "ভেন্ডরের সেটেলমেন্ট মুছেছেন"],
  [/^Vendor return recorded \((\d+) products?\)$/, (g) => `ভেন্ডরের রিটার্ন লিখেছেন (${g[1]}টি পণ্য)`],
];

/** The saved sentence, in the page language. English is returned as saved. */
export function summaryText(summary: string | null | undefined, lang: ActivityLang): string {
  const original = (summary ?? "").trim();
  if (!original || lang === "en") return original;

  for (const [pattern, build] of RULES) {
    const match = pattern.exec(original);
    if (match) return bnDigits(build(match));
  }
  return bnDigits(original);
}
