import { invoiceDue, invoicePreviousDue } from "@/lib/utils/invoiceDue";
import { getActor } from "@/lib/permissions/server";
import { NextRequest, NextResponse } from "next/server";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { Currency, CURRENCY_NAMES } from "@/lib/types/enums";
import {
  InvoicePdfProduct as Product,
  InvoicePdfStore as Store,
  InvoicePdfCustomer as Customer,
  InvoicePdfAdditionalCharge as AdditionalCharge,
  applyBengaliFont,
  formatStatus,
  hasBengali,
  registerBengaliFont,
} from "@/lib/utils/invoicePdfHelpers";
import { enableBengaliText } from "@/lib/pdf/bengaliPdfText";
import { splitGiftNote } from "@/lib/utils/giftLine";
import { exchangeTotalLabel } from "@/lib/utils/exchange";
import { loadBengaliFontServer } from "@/lib/pdf/bengaliFontServer";

import { formatDate } from "@/lib/utils/formatDate";
interface InvoiceRequest {
  store: Store;
  orderId: string;
  customer: Customer;
  products: Product[];
  currency: Currency;
  subtotal: number;
  deliveryCharge: number;
  taxAmount: number;
  discountAmount?: number;
  /** What the customer's membership took off (not part of discountAmount). */
  memberDiscount?: number;
  /** The customer's membership number, printed under their details when they are a member. */
  memberNumber?: string | null;
  additionalCharges?: AdditionalCharge[];
  totalDue: number;
  amountPaid?: number;
  /** What the customer still owes on their other unpaid orders (store option). */
  previousDue?: number;
  /** A return / exchange: the original order number. totalDue may then be negative. */
  exchangeOf?: string | null;
  paymentStatus?: string;
  paymentMethod?: string;
  orderStatus?: string;
  notes?: string;
  orderCreatedAt?: string | null;
  type?: "A4" | "POS";
}

export async function POST(req: NextRequest) {
  try {
    // Dashboard-only: the caller must be signed in as store staff.
    const actorResult = await getActor();
    if (!actorResult.ok) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body: InvoiceRequest = await req.json();
    const { type = "A4", ...invoiceData } = body;

    if (type === "POS") {
      return generatePOSPDF(invoiceData);
    } else {
      return generateA4PDF(invoiceData);
    }
  } catch (error) {
    console.error("PDF Generation Error:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error occurred";

    return NextResponse.json(
      {
        error: "Failed to generate PDF",
        details:
          process.env.NODE_ENV === "development" ? errorMessage : undefined,
      },
      { status: 500 },
    );
  }
}

// ==================== A4 PDF GENERATION ====================
async function generateA4PDF(body: Omit<InvoiceRequest, "type">) {
  const {
    store,
    orderId,
    customer,
    products,
    currency,
    subtotal,
    deliveryCharge,
    taxAmount,
    discountAmount = 0,
    memberDiscount = 0,
    memberNumber = null,
    additionalCharges = [],
    totalDue,
    amountPaid,
    previousDue = 0,
    exchangeOf = null,
    paymentStatus = "Pending",
    paymentMethod = "N/A",
    orderStatus = "Processing",
    notes = "",
    orderCreatedAt,
  } = body;

  const orderDate = orderCreatedAt ? new Date(orderCreatedAt) : new Date();
  const orderDateStr = formatDate(orderDate);
  const orderTimeStr = orderDate.toLocaleTimeString("en-US", {
    hour12: true,
    hour: "numeric",
    minute: "2-digit",
  });

  if (!store || !orderId || !customer || !products?.length) {
    return NextResponse.json(
      { error: "Missing required fields" },
      { status: 400 },
    );
  }

  const pageWidth = 210;
  const margin = 15;
  const lineHeight = 5;

  // A4, so it prints at real size; a long invoice continues on more pages.
  const pageHeight = 297;

  const pdf = new jsPDF({
    unit: "mm",
    format: "a4",
    compress: true,
  });
  enableBengaliText(pdf, loadBengaliFontServer());

  // Load Bengali font once; use it only for text that actually contains Bengali
  const bengaliLoaded = registerBengaliFont(pdf);

  let y = margin;

  pdf.setFont("helvetica");

  // ==================== HEADER SECTION ====================
  pdf.setFontSize(24);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(29, 78, 216);
  applyBengaliFont(pdf, store.name, bengaliLoaded);
  pdf.text(store.name, margin, y);
  pdf.setFont("helvetica", "normal"); // restore

  y += 8;
  pdf.setFontSize(10);
  pdf.setTextColor(0, 0, 0);

  const contactInfo = [];
  if (store.address) contactInfo.push(`Address:  ${store.address}`);
  if (store.phone) contactInfo.push(`Phone:  ${store.phone}`);
  if (store.email) contactInfo.push(`Email: ${store.email}`);

  contactInfo.forEach((info, index) => {
    pdf.setFont("helvetica", "normal");
    applyBengaliFont(pdf, info, bengaliLoaded);
    pdf.text(info, margin, y + index * lineHeight);
  });
  pdf.setFont("helvetica", "normal"); // restore

  y += contactInfo.length * lineHeight + 5;

  // Invoice title (always English — Helvetica bold)
  pdf.setFontSize(20);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(29, 78, 216);
  const invoiceTitle = exchangeOf ? "EXCHANGE INVOICE" : "INVOICE";
  const invoiceTitleWidth = pdf.getTextWidth(invoiceTitle);
  pdf.text(invoiceTitle, pageWidth - margin - invoiceTitleWidth, margin);

  pdf.setFontSize(10);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(0, 0, 0);

  const invoiceDetails = [
    { label: "Invoice #", value: orderId },
    ...(exchangeOf ? [{ label: "Exchange of", value: exchangeOf }] : []),
    {
      label: "Currency",
      value: CURRENCY_NAMES[currency as Currency] || "Taka",
    },
    { label: "Payment Status", value: formatStatus(paymentStatus) },
    { label: "Order Status", value: formatStatus(orderStatus) },
  ];

  let rightY = margin + 10;
  invoiceDetails.forEach((detail) => {
    const text = `${detail.label}: ${detail.value}`;
    const textWidth = pdf.getTextWidth(text);
    pdf.text(text, pageWidth - margin - textWidth, rightY);
    rightY += 5;
  });

  y = Math.max(y, rightY) + 8;
  pdf.setDrawColor(200, 200, 200);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 5;

  // ==================== CUSTOMER SECTION ====================
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text("Bill To:", margin, y);

  y += 5;
  pdf.setFontSize(10);

  const customerInfo = [
    customer.name,
    customer.address,
    customer.contact ? `Phone: ${customer.contact}` : null,
    customer.email ? `Email: ${customer.email}` : null,
    memberNumber ? `Member ID: ${memberNumber}` : null,
  ].filter(Boolean) as string[];

  customerInfo.forEach((info, index) => {
    pdf.setFont("helvetica", "normal");
    applyBengaliFont(pdf, info, bengaliLoaded);
    pdf.text(info, margin, y + index * lineHeight);
  });
  pdf.setFont("helvetica", "normal"); // restore

  y += customerInfo.length * lineHeight + 8;

  // ==================== PRODUCTS TABLE ====================
  // autoTable always uses Helvetica for headers/labels.
  // didParseCell switches to Bengali only for body cells that need it.
  autoTable(pdf, {
    startY: y,
    head: [["Item", "Quantity", "Unit Price", "Total"]],
    body: products.map((p) => [
      p.name,
      p.qty.toString(),
      p.price.toFixed(2),
      (p.qty * p.price).toFixed(2),
    ]),
    theme: "grid",
    styles: {
      fontSize: 10,
      cellPadding: 3,
      overflow: "linebreak",
      lineWidth: 0.1,
      font: "helvetica",
    },
    headStyles: {
      fillColor: [29, 78, 216],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      lineWidth: 0.1,
      font: "helvetica",
    },
    columnStyles: {
      0: { cellWidth: 80 },
      1: { cellWidth: 25, halign: "center" },
      2: { cellWidth: 35, halign: "right" },
      3: { cellWidth: 35, halign: "right" },
    },
    didParseCell: (data) => {
      // Switch to Bengali font only for body cells that contain Bengali text
      if (bengaliLoaded && data.section === "body") {
        const cellText = String(data.cell.raw ?? "");
        if (hasBengali(cellText)) {
          data.cell.styles.font = "NotoSansBengali";
          data.cell.styles.fontStyle = "normal";
        }
      }
    },
    margin: { left: margin, right: margin },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const finalY = (pdf as any).lastAutoTable.finalY + 8;

  // ==================== SUMMARY SECTION ====================
  const summaryData = [
    { label: "Subtotal", value: subtotal },
    { label: "Discount", value: -Math.abs(discountAmount) },
    { label: "Member discount", value: -Math.abs(memberDiscount) },
    { label: "Delivery Charge", value: deliveryCharge },
    { label: "Tax", value: taxAmount },
  ];

  const summaryX = pageWidth - margin - 70;
  let summaryY = finalY;

  // Starts a new page when what comes next won't fit under what is already drawn.
  const ensureSpace = (needed: number) => {
    if (summaryY + needed > pageHeight - margin) {
      pdf.addPage();
      summaryY = margin;
    }
  };

  // Keep the totals together: rows, grand total and the payment line.
  const summaryRowCount =
    summaryData.filter((item) => item.value !== 0).length +
    additionalCharges.filter((charge) => charge.amount !== 0).length;
  ensureSpace(summaryRowCount * 5 + 15);

  summaryData.forEach((item) => {
    if (item.value !== 0) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(11);
      pdf.setTextColor(0, 0, 0);
      pdf.text(item.label, summaryX, summaryY);
      pdf.text(`${item.value.toFixed(2)}`, pageWidth - margin, summaryY, {
        align: "right",
      });
      summaryY += 5;
    }
  });

  if (additionalCharges.length > 0) {
    additionalCharges.forEach((charge) => {
      if (charge.amount !== 0) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(11);
        pdf.setTextColor(0, 0, 0);
        // Label might be Bengali
        applyBengaliFont(pdf, charge.label, bengaliLoaded);
        pdf.text(charge.label, summaryX, summaryY);
        pdf.setFont("helvetica", "normal");
        pdf.text(`${charge.amount.toFixed(2)}`, pageWidth - margin, summaryY, {
          align: "right",
        });
        summaryY += 5;
      }
    });
  }

  summaryY += 1;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.setTextColor(29, 78, 216);
  pdf.text(exchangeOf ? exchangeTotalLabel(totalDue, paymentMethod, paymentStatus).toUpperCase() : "GRAND TOTAL", summaryX, summaryY);
  pdf.text(`${(exchangeOf ? Math.abs(totalDue) : totalDue).toFixed(2)}`, pageWidth - margin, summaryY, {
    align: "right",
  });

  pdf.setTextColor(0, 0, 0);
  summaryY += 6;

  const payment = invoiceDue(totalDue, amountPaid, paymentStatus);
  if (payment.show) {
    ensureSpace(12);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.text("Paid", summaryX, summaryY);
    pdf.text(payment.paid.toFixed(2), pageWidth - margin, summaryY, { align: "right" });
    summaryY += 5;

    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(220, 38, 38);
    pdf.text("Due", summaryX, summaryY);
    pdf.text(payment.due.toFixed(2), pageWidth - margin, summaryY, { align: "right" });
    pdf.setTextColor(0, 0, 0);
    summaryY += 6;
  }

  const previous = invoicePreviousDue(totalDue, amountPaid, paymentStatus, previousDue);
  if (previous.show) {
    ensureSpace(12);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.text("Previous due", summaryX, summaryY);
    pdf.text(previous.previous.toFixed(2), pageWidth - margin, summaryY, { align: "right" });
    summaryY += 5;

    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(220, 38, 38);
    pdf.text("Total outstanding", summaryX, summaryY);
    pdf.text(previous.outstanding.toFixed(2), pageWidth - margin, summaryY, { align: "right" });
    pdf.setTextColor(0, 0, 0);
    summaryY += 6;
  }

  // ==================== PAYMENT METHOD ====================
  if (paymentMethod && paymentMethod !== "N/A") {
    ensureSpace(8);
    pdf.setFontSize(11);
    pdf.setFont("helvetica", "bold");
    pdf.text("Payment Method:", margin, summaryY);

    pdf.setFont("helvetica", "normal");
    const methodText =
      paymentMethod === "cod"
        ? "Cash on Delivery"
        : paymentMethod.toUpperCase();
    pdf.text(methodText, margin + 40, summaryY);
    summaryY += 8;
  }

  // ==================== NOTES ====================
  if (notes) {
    ensureSpace(10);
    pdf.setFontSize(10);
    pdf.setFont("helvetica", "italic");
    pdf.text("Notes:", margin, summaryY);
    pdf.setFont("helvetica", "normal");
    applyBengaliFont(pdf, notes, bengaliLoaded);

    const notesLines = pdf.splitTextToSize(notes, pageWidth - 2 * margin);
    notesLines.forEach((line: string) => {
      summaryY += 5;
      if (summaryY > pageHeight - margin) {
        pdf.addPage();
        summaryY = margin + 5;
      }
      pdf.text(line, margin, summaryY);
    });
    pdf.setFont("helvetica", "normal");
    summaryY += 8;
  }

  // ==================== FOOTER ====================
  // The footer (generated time + thank-you line) stays in one piece.
  ensureSpace(50);
  summaryY += 10;
  pdf.setDrawColor(220, 220, 220);
  pdf.line(margin, summaryY, pageWidth - margin, summaryY);
  summaryY += 8;

  pdf.setFontSize(9);
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(80, 80, 80);
  pdf.text("Invoice Generated:", margin, summaryY);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(100, 100, 100);
  pdf.text(`Date: ${orderDateStr}`, margin, summaryY + 4);
  pdf.text(`Time: ${orderTimeStr}`, margin, summaryY + 8);

  summaryY += 20;
  pdf.setDrawColor(220, 220, 220);
  pdf.line(margin, summaryY, pageWidth - margin, summaryY);
  summaryY += 6;

  pdf.setFontSize(9);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(128, 128, 128);
  // Store name in footer may be Bengali
  const thankYouPrefix = "Thank you for choosing ";
  applyBengaliFont(pdf, store.name, bengaliLoaded);
  pdf.text(
    `${thankYouPrefix}${store.name}`,
    pageWidth / 2,
    summaryY,
    { align: "center" },
  );
  pdf.setFont("helvetica", "normal");

  // ==================== OUTPUT ====================
  const pdfBuffer = Buffer.from(pdf.output("arraybuffer"));

  return new NextResponse(pdfBuffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="invoice_${orderId}.pdf"`,
      "Content-Length": pdfBuffer.length.toString(),
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}

// ==================== POS PDF GENERATION ====================
async function generatePOSPDF(body: Omit<InvoiceRequest, "type">) {
  const {
    store,
    orderId,
    customer,
    products,
    subtotal,
    deliveryCharge,
    taxAmount,
    discountAmount = 0,
    memberDiscount = 0,
    additionalCharges = [],
    totalDue,
    amountPaid,
    previousDue = 0,
    exchangeOf = null,
    paymentStatus = "Pending",
    paymentMethod = "N/A",
    orderStatus = "Processing",
    notes = "",
    orderCreatedAt,
  } = body;

  const orderDate = orderCreatedAt ? new Date(orderCreatedAt) : new Date();
  const orderDateStr = formatDate(orderDate);
  const orderTimeStr = orderDate.toLocaleTimeString("en-US", {
    hour12: true,
    hour: "numeric",
    minute: "2-digit",
  });

  if (!store || !orderId || !customer || !products?.length) {
    return NextResponse.json(
      { error: "Missing required fields" },
      { status: 400 },
    );
  }

  const pdf = new jsPDF({
    unit: "mm",
    format: [80, 297],
    compress: true,
  });
  enableBengaliText(pdf, loadBengaliFontServer());

  const bengaliLoaded = registerBengaliFont(pdf);

  const pageWidth = 80;
  const margin = 3;
  let y = margin;
  const smallLineHeight = 3.5;

  pdf.setFont("courier", "normal");

  // ==================== STORE HEADER ====================
  pdf.setFontSize(12);
  pdf.setFont("courier", "bold");
  applyBengaliFont(pdf, store.name, bengaliLoaded);
  pdf.text(store.name, pageWidth / 2, y, { align: "center" });
  pdf.setFont("courier", "normal");
  y += 5;

  if (store.address) {
    pdf.setFontSize(8);
    applyBengaliFont(pdf, store.address, bengaliLoaded);
    const addressLines = pdf.splitTextToSize(
      store.address,
      pageWidth - 2 * margin,
    );
    addressLines.forEach((line: string) => {
      pdf.text(line, pageWidth / 2, y, { align: "center" });
      y += 4;
    });
    pdf.setFont("courier", "normal");
  }

  if (store.phone) {
    pdf.setFont("courier", "normal");
    pdf.setFontSize(8);
    pdf.text(`Tel: ${store.phone}`, pageWidth / 2, y, { align: "center" });
    y += 4;
  }

  y += 2;
  pdf.setDrawColor(0, 0, 0);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 4;

  // ==================== INVOICE HEADER ====================
  pdf.setFontSize(10);
  pdf.setFont("courier", "bold");
  pdf.text(exchangeOf ? "EXCHANGE" : "INVOICE", pageWidth / 2, y, { align: "center" });
  y += 4;

  pdf.setFontSize(8);
  pdf.setFont("courier", "normal");
  pdf.text(`#${orderId}`, pageWidth / 2, y, { align: "center" });
  y += 3;

  if (exchangeOf) {
    pdf.text(`Exchange of #${exchangeOf}`, pageWidth / 2, y, { align: "center" });
    y += 3;
  }

  pdf.text(
    `${orderDateStr} ${orderTimeStr}`,
    pageWidth / 2,
    y,
    { align: "center" },
  );
  y += 4;

  pdf.line(margin, y, pageWidth - margin, y);
  y += 4;

  // ==================== CUSTOMER INFO ====================
  pdf.setFont("courier", "bold");
  pdf.setFontSize(9);
  pdf.text("CUSTOMER", margin, y);
  y += 4;

  pdf.setFontSize(8);
  const customerName =
    customer.name.length > 30
      ? customer.name.substring(0, 28) + ".."
      : customer.name;
  pdf.setFont("courier", "normal");
  applyBengaliFont(pdf, customerName, bengaliLoaded);
  pdf.text(customerName, margin, y);
  pdf.setFont("courier", "normal");
  y += 3.5;

  if (customer.contact) {
    pdf.setFont("courier", "normal");
    pdf.text(`Tel: ${customer.contact}`, margin, y);
    y += 3.5;
  }

  if (customer.address) {
    pdf.setFont("courier", "normal");
    applyBengaliFont(pdf, customer.address, bengaliLoaded);
    const addressLines = pdf.splitTextToSize(
      customer.address,
      pageWidth - 2 * margin,
    );
    addressLines.forEach((line: string) => {
      pdf.text(line, margin, y);
      y += 3.5;
    });
    pdf.setFont("courier", "normal");
  }

  y += 1;
  pdf.line(margin, y, pageWidth - margin, y);
  y += 4;

  // ==================== PRODUCTS TABLE ====================
  pdf.setFont("courier", "bold");
  pdf.setFontSize(8);

  const colWidths = { item: 30, qty: 10, price: 12, total: 12 };

  pdf.text("ITEM", margin, y);
  pdf.text("QTY", margin + colWidths.item, y);
  pdf.text("PRICE", margin + colWidths.item + colWidths.qty, y);
  pdf.text("TOTAL", pageWidth - margin - colWidths.total, y, {
    align: "right",
  });

  y += 3;
  pdf.line(margin, y, pageWidth - margin, y);
  y += 3;

  pdf.setFont("courier", "normal");
  products.forEach((product) => {
    const qtyText = product.qty.toString();
    const priceText = product.price.toFixed(2);
    const totalText = (product.qty * product.price).toFixed(2);

    const maxChars = Math.floor(colWidths.item / 1.5);
    // A free gift's note goes on its own line below, so cutting a long name never drops it.
    const { base, note } = splitGiftNote(product.name);
    // A bundle's contents follow its name, one per line (see bundleLines.ts).
    const [title, ...contents] = base.split("\n");
    let itemName = title;
    if (itemName.length > maxChars) {
      itemName = itemName.substring(0, maxChars - 3) + "...";
    }

    applyBengaliFont(pdf, itemName, bengaliLoaded);
    pdf.text(itemName, margin, y);
    pdf.setFont("courier", "normal");

    const qtyX = margin + colWidths.item + colWidths.qty / 2;
    pdf.text(qtyText, qtyX, y, { align: "center" });

    const priceX = margin + colWidths.item + colWidths.qty + colWidths.price;
    pdf.text(priceText, priceX, y, { align: "right" });

    pdf.text(totalText, pageWidth - margin, y, { align: "right" });

    y += smallLineHeight;

    for (const content of contents) {
      const text = content.trim().length > maxChars ? `${content.trim().substring(0, maxChars - 3)}...` : content.trim();
      applyBengaliFont(pdf, text, bengaliLoaded);
      pdf.text(text, margin, y);
      pdf.setFont("courier", "normal");
      y += smallLineHeight;
    }

    if (note) {
      applyBengaliFont(pdf, note, bengaliLoaded);
      pdf.text(note.trim(), margin, y);
      pdf.setFont("courier", "normal");
      y += smallLineHeight;
    }
  });

  y += 2;
  pdf.line(margin, y, pageWidth - margin, y);
  y += 4;

  // ==================== SUMMARY ====================
  pdf.setFont("courier", "normal");
  pdf.setFontSize(9);

  const summaryLabelX = margin;
  const summaryValueX = pageWidth - margin;

  if (subtotal !== 0) {
    pdf.text("Subtotal:", summaryLabelX, y);
    pdf.text(`${subtotal.toFixed(2)}`, summaryValueX, y, { align: "right" });
    y += 4;
  }

  if (discountAmount > 0) {
    pdf.text("Discount:", summaryLabelX, y);
    pdf.text(`-${discountAmount.toFixed(2)}`, summaryValueX, y, {
      align: "right",
    });
    y += 4;
  }

  if (memberDiscount > 0) {
    pdf.text("Member disc.:", summaryLabelX, y);
    pdf.text(`-${memberDiscount.toFixed(2)}`, summaryValueX, y, {
      align: "right",
    });
    y += 4;
  }

  if (deliveryCharge > 0) {
    pdf.text("Delivery:", summaryLabelX, y);
    pdf.text(`${deliveryCharge.toFixed(2)}`, summaryValueX, y, {
      align: "right",
    });
    y += 4;
  }

  if (taxAmount > 0) {
    pdf.text("Tax:", summaryLabelX, y);
    pdf.text(`${taxAmount.toFixed(2)}`, summaryValueX, y, { align: "right" });
    y += 4;
  }

  if (additionalCharges.length > 0) {
    additionalCharges.forEach((charge) => {
      if (charge.amount !== 0) {
        pdf.setFont("courier", "normal");
        applyBengaliFont(pdf, charge.label, bengaliLoaded);
        pdf.text(`${charge.label}:`, summaryLabelX, y);
        pdf.setFont("courier", "normal");
        pdf.text(`${charge.amount.toFixed(2)}`, summaryValueX, y, {
          align: "right",
        });
        y += 4;
      }
    });
  }

  pdf.setFont("courier", "bold");
  pdf.setFontSize(10);
  pdf.text(exchangeOf ? `${exchangeTotalLabel(totalDue, paymentMethod, paymentStatus)}:` : "TOTAL:", summaryLabelX, y);
  pdf.text(`${(exchangeOf ? Math.abs(totalDue) : totalDue).toFixed(2)}`, summaryValueX, y, { align: "right" });
  y += 4;

  const payment = invoiceDue(totalDue, amountPaid, paymentStatus);
  if (payment.show) {
    pdf.text("Paid:", summaryLabelX, y);
    pdf.text(payment.paid.toFixed(2), summaryValueX, y, { align: "right" });
    y += 4;
    pdf.text("Due:", summaryLabelX, y);
    pdf.text(payment.due.toFixed(2), summaryValueX, y, { align: "right" });
    y += 4;
  }

  const previous = invoicePreviousDue(totalDue, amountPaid, paymentStatus, previousDue);
  if (previous.show) {
    pdf.text("Previous due:", summaryLabelX, y);
    pdf.text(previous.previous.toFixed(2), summaryValueX, y, { align: "right" });
    y += 4;
    pdf.text("Total outstanding:", summaryLabelX, y);
    pdf.text(previous.outstanding.toFixed(2), summaryValueX, y, { align: "right" });
    y += 4;
  }

  y += 2;
  pdf.line(margin, y, pageWidth - margin, y);
  y += 4;

  // ==================== PAYMENT INFO ====================
  pdf.setFontSize(9);
  pdf.setFont("courier", "bold");
  const paymentMethodText =
    paymentMethod === "cod" ? "CASH" : paymentMethod.toUpperCase();
  pdf.text(`Payment: ${paymentMethodText}`, pageWidth / 2, y, {
    align: "center",
  });
  y += 3.5;

  pdf.setFont("courier", "normal");
  pdf.text(`Status: ${formatStatus(paymentStatus)}`, pageWidth / 2, y, {
    align: "center",
  });
  y += 3.5;

  pdf.text(`Order: ${formatStatus(orderStatus)}`, pageWidth / 2, y, {
    align: "center",
  });

  // ==================== NOTES ====================
  if (notes) {
    y += 8;
    pdf.setFontSize(8);
    pdf.setFont("courier", "italic");
    pdf.text("Notes:", margin, y);
    y += 3;

    pdf.setFont("courier", "normal");
    applyBengaliFont(pdf, notes, bengaliLoaded);
    const notesLines = pdf.splitTextToSize(notes, pageWidth - 2 * margin);
    notesLines.forEach((line: string) => {
      pdf.text(line, margin, y);
      y += 3.5;
    });
    pdf.setFont("courier", "normal");
  }

  // ==================== FOOTER ====================
  y += 8;
  pdf.setFontSize(8);
  pdf.setFont("courier", "normal");
  applyBengaliFont(pdf, store.name, bengaliLoaded);
  pdf.text(`Thank you for choosing ${store.name}`, pageWidth / 2, y, {
    align: "center",
  });
  pdf.setFont("courier", "normal");
  y += 3;
  pdf.text("Please retain this receipt", pageWidth / 2, y, { align: "center" });

  // ==================== OUTPUT ====================
  const pdfBuffer = Buffer.from(pdf.output("arraybuffer"));

  return new NextResponse(pdfBuffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="pos_receipt_${orderId}.pdf"`,
      "Content-Length": pdfBuffer.length.toString(),
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}

// OPTIONS method for CORS
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}
