// lib/queries/ContactUS.ts
"use server";
import { supabaseAdmin as supabase } from "@/lib/supabase/admin";
import { sendContactAdminNotice } from "@/lib/email/contactNoticeEmail";

export interface ContactUSPayload {
  full_name: string;
  email: string;
  company_name: string;
  phone_number: string; // <-- ADD THIS LINE
  message: string;
  source: string;
}

export async function createContactUS(payload: ContactUSPayload) {
  const { data, error } = await supabase
    .from("contact_us")
    .insert([payload])
    .select(); // optional: return inserted row

  if (error) {
    throw error;
  }

  // The message is already saved; a mail failure must never fail the form.
  try {
    await sendContactAdminNotice({
      fullName: payload.full_name,
      email: payload.email,
      companyName: payload.company_name,
      phoneNumber: payload.phone_number,
      message: payload.message,
      source: payload.source,
    });
  } catch (mailError) {
    console.error("sendContactAdminNotice failed (non-fatal):", mailError);
  }
  return data;
}
