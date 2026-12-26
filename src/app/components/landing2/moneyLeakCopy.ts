import type { Lang } from "@/lib/i18n/translations";

/**
 * Words for the "money you lose to failed COD orders" calculator, English and
 * Bangla. Kept next to the component so it never renders against an older
 * copy of the big translations module.
 */
const EN = {
  eyebrow: "Do the math",
  title: "How much do returned COD orders cost you?",
  sub: "Move the sliders to match your shop. The math runs on your numbers, not ours.",
  ordersLabel: "Orders a month",
  returnLabel: "Orders that come back",
  returnHint: "refused at the door, phone off, fake address",
  courierLabel: "Courier charge lost on each one",
  courierHint: "delivery plus return charge",
  adsLabel: "Facebook ad spend a month",
  resultTitle: "You lose about",
  perMonth: "a month",
  perYear: "That is {amount} a year.",
  failedOrders: "{count} orders come back every month",
  courierLoss: "Courier charges paid for nothing",
  adsLoss: "Ad money spent on orders that never paid",
  adsNote: "Worse: Facebook thinks those were real buyers and finds you more people like them.",
  howTitle: "How Shei Hoise cuts this",
  how1Title: "Check the number before you ship",
  how1Body:
    "Every order shows the phone number's delivery history across all Shei Hoise shops: how many were delivered and how many came back.",
  how2Title: "Your ads learn from real buyers",
  how2Body:
    "For a risky order, the Purchase event waits until the parcel is delivered. Facebook stops looking for more people who never pay.",
  catchLabel: "If you stop this many of them before shipping",
  catchResult: "you keep {amount} a month",
  catchNote: "An example, not a promise. It depends on your customers.",
  cta: "Start free and check your next order",
  ctaFine: "Free plan, no card. 7 days of full access.",
} as const;

type Widen<T> = T extends string ? string : { readonly [K in keyof T]: Widen<T[K]> };

/** The shape of the words; Bangla must give every key English has. */
export type MoneyLeakCopy = Widen<typeof EN>;

const BN: MoneyLeakCopy = {
  eyebrow: "হিসাব করে দেখুন",
  title: "ফেরত আসা COD অর্ডারে আপনার কত টাকা যায়?",
  sub: "স্লাইডারগুলো আপনার দোকানের মতো করে সাজান। হিসাব হবে আপনার সংখ্যায়, আমাদের না।",
  ordersLabel: "মাসে কত অর্ডার",
  returnLabel: "কত অর্ডার ফেরত আসে",
  returnHint: "দরজায় নেয়নি, ফোন বন্ধ, ভুয়া ঠিকানা",
  courierLabel: "প্রতিটায় কুরিয়ার চার্জ গচ্চা",
  courierHint: "ডেলিভারি আর রিটার্ন চার্জ মিলিয়ে",
  adsLabel: "মাসে ফেসবুক অ্যাডের খরচ",
  resultTitle: "আপনি হারাচ্ছেন প্রায়",
  perMonth: "প্রতি মাসে",
  perYear: "বছরে {amount}।",
  failedOrders: "প্রতি মাসে {count}টা অর্ডার ফেরত আসে",
  courierLoss: "শুধু শুধু দেওয়া কুরিয়ার চার্জ",
  adsLoss: "যে অর্ডারের টাকা আসেনি, তার পেছনে অ্যাডের খরচ",
  adsNote: "আরও খারাপ: ফেসবুক এদের আসল ক্রেতা ভাবে, আর এমন আরও মানুষ খুঁজে আনে।",
  howTitle: "Shei Hoise যেভাবে এটা কমায়",
  how1Title: "পাঠানোর আগে নম্বরটা যাচাই",
  how1Body:
    "প্রতিটা অর্ডারে দেখা যায় ওই ফোন নম্বরের ডেলিভারির ইতিহাস, Shei Hoise-এর সব দোকান মিলিয়ে: কতগুলো নিয়েছে, কতগুলো ফেরত দিয়েছে।",
  how2Title: "অ্যাড শেখে আসল ক্রেতা থেকে",
  how2Body:
    "ঝুঁকির অর্ডারে পার্সেল ডেলিভারি না হওয়া পর্যন্ত Purchase খবর ফেসবুকে যায় না। ফেসবুক আর টাকা না দেওয়া মানুষ খুঁজে আনে না।",
  catchLabel: "এর মধ্যে এতগুলো পাঠানোর আগে আটকাতে পারলে",
  catchResult: "মাসে বাঁচে {amount}",
  catchNote: "এটা একটা উদাহরণ, প্রতিশ্রুতি না। আপনার কাস্টমারের উপর নির্ভর করে।",
  cta: "ফ্রিতে শুরু করে পরের অর্ডারটা যাচাই করুন",
  ctaFine: "ফ্রি প্ল্যান, কার্ড লাগবে না। ৭ দিন সব ফিচার।",
};

export const MONEY_LEAK_COPY: Record<Lang, MoneyLeakCopy> = { en: EN, bn: BN };
