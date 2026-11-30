"use server";
/* eslint-disable @typescript-eslint/no-explicit-any */
// lib/queries/customers/getCustomerByEmail.ts - FIXED VERSION
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** The signed-in auth user's id from the session cookie, or null. */
async function getSessionUserId(): Promise<string | null> {
  try {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

// Define types for the store customer links
interface StoreLink {
  store_id: string;
  stores: {
    id: string;
    store_slug: string;
    store_name: string;
  } | null;
}

interface CustomerProfile {
  id: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
  created_at?: string;
  updated_at?: string;
}

interface StoreCustomer {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  auth_user_id: string | null;
  profile_id: string | null;
  created_at: string;
  updated_at: string;
  customer_profiles?: CustomerProfile | null;
  store_customer_links: StoreLink[];
}

export async function getCustomerByEmail(email: string, store_slug?: string): Promise<StoreCustomer | null> {
  try {
    

    if (!email || email.trim() === '') {
      console.error("❌ Email is required");
      return null;
    }

    // Step 1: First get the customer basic info
    const { data: customer, error: customerError } = await supabaseAdmin
      .from("store_customers")
      .select(`
        id,
        email,
        phone,
        auth_user_id,
        profile_id,
        created_at,
        updated_at
      `)
      .eq("email", email.toLowerCase())
      .maybeSingle();

    if (customerError) {
      console.error("❌ Error fetching customer:", {
        message: customerError.message,
        details: customerError.details,
        code: customerError.code
      });
      return null;
    }

    if (!customer) {
      return null;
    }

    

    // Step 2: The saved address (customer_profiles) is deliberately NOT
    // returned. This action is callable anonymously from the storefront login
    // and checkout, which only need id / profile_id / email / auth_user_id —
    // returning the address let anyone read it by typing a phone or email.
    const customerProfile: CustomerProfile | null = null;

    // Step 3: Get store links
    const storeLinks: StoreLink[] = [];
    const { data: links, error: linksError } = await supabaseAdmin
      .from("store_customer_links")
      .select(`
        store_id,
        stores (
          id,
          store_slug,
          store_name
        )
      `)
      .eq("customer_id", customer.id);

    if (linksError) {
      console.error("❌ Error fetching store links:", linksError);
    } else if (links) {
      // Transform the data to match our StoreLink interface
      links.forEach((link: any) => {
        // Supabase returns stores as an array, but we expect a single object
        const storeData = Array.isArray(link.stores) ? link.stores[0] : link.stores;
        
        storeLinks.push({
          store_id: link.store_id,
          stores: storeData ? {
            id: storeData.id,
            store_slug: storeData.store_slug,
            store_name: storeData.store_name
          } : null
        });
      });
      
      
      // Filter by store_slug if provided
      if (store_slug) {
        const filteredLinks = storeLinks.filter((link: StoreLink) => 
          link.stores && link.stores.store_slug === store_slug
        );
        
        // Return combined data with filtered links
        const result: StoreCustomer = {
          ...customer,
          name: null, // not exposed to anonymous callers
          customer_profiles: customerProfile,
          store_customer_links: filteredLinks
        };

       

        return result;
      }
    }

    // Return combined data with all store links
    const result: StoreCustomer = {
      ...customer,
      name: null, // not exposed to anonymous callers
      customer_profiles: customerProfile,
      store_customer_links: storeLinks
    };

    

    return result;

  } catch (error: any) {
    console.error("💥 Unexpected error in getCustomerByEmail:", {
      message: error.message,
      stack: error.stack
    });
    return null;
  }
}

// NEW FUNCTION: Link auth user to existing customer
export async function linkAuthToCustomer(customerId: string, authUserId: string): Promise<boolean> {
  try {
    if (!customerId || !authUserId) return false;

    // Callable from the browser, so never trust the arguments alone:
    // - if a session is present it must be the user being linked, and
    // - a customer already linked to a different login is never re-pointed
    //   (that would hand someone else's order history to the caller).
    const sessionUserId = await getSessionUserId();
    if (sessionUserId && sessionUserId !== authUserId) return false;

    const { data: authUser, error: authUserError } =
      await supabaseAdmin.auth.admin.getUserById(authUserId);
    if (authUserError || !authUser?.user) return false;

    const { data: existing } = await supabaseAdmin
      .from("store_customers")
      .select("auth_user_id")
      .eq("id", customerId)
      .maybeSingle();
    if (!existing) return false;
    if (existing.auth_user_id === authUserId) return true;
    if (existing.auth_user_id) return false;

    const { error } = await supabaseAdmin
      .from("store_customers")
      .update({
        auth_user_id: authUserId,
        updated_at: new Date().toISOString()
      })
      .eq("id", customerId)
      .is("auth_user_id", null);

    if (error) {
      console.error("❌ Failed to link auth user:", error);
      return false;
    }

    return true;
  } catch (error) {
    console.error("💥 Error linking auth user:", error);
    return false;
  }
}

// NEW FUNCTION: Get customer by auth user ID
export async function getCustomerByAuthUserId(authUserId: string, store_slug?: string): Promise<StoreCustomer | null> {
  try {
    // Only the signed-in user may look up their own customer row.
    const sessionUserId = await getSessionUserId();
    if (!sessionUserId || sessionUserId !== authUserId) return null;

    // First try to find customer by auth_user_id
    const { data: customer, error } = await supabaseAdmin
      .from("store_customers")
      .select(`
        id,
        name,
        email,
        phone,
        auth_user_id,
        profile_id,
        created_at,
        updated_at
      `)
      .eq("auth_user_id", authUserId)
      .maybeSingle();

    if (error) {
      console.error("❌ Error fetching customer by auth_user_id:", error);
      return null;
    }

    if (!customer) {
      return null;
    }

    

    // Get store links
    const { data: links } = await supabaseAdmin
      .from("store_customer_links")
      .select(`
        store_id,
        stores (
          id,
          store_slug,
          store_name
        )
      `)
      .eq("customer_id", customer.id);

    const storeLinks: StoreLink[] = (links || []).map((link: any) => ({
      store_id: link.store_id,
      stores: Array.isArray(link.stores) ? link.stores[0] : link.stores
    }));

    // Filter by store_slug if provided
    const filteredLinks = store_slug 
      ? storeLinks.filter((link: StoreLink) => link.stores?.store_slug === store_slug)
      : storeLinks;

    return {
      ...customer,
      customer_profiles: null, // We'll fetch this if needed
      store_customer_links: filteredLinks
    };
  } catch (error) {
    console.error("💥 Error in getCustomerByAuthUserId:", error);
    return null;
  }
}

// NEW FUNCTION: Update customer email by phone
export async function updateCustomerEmailByPhone(phone: string, email: string): Promise<boolean> {
  try {
    
    // Only fills in a missing email. The storefront login uses this for a
    // phone-only customer; it must never overwrite an existing email, or
    // anyone could take over an account by knowing its phone number.
    const { error } = await supabaseAdmin
      .from("store_customers")
      .update({
        email: email.toLowerCase(),
        updated_at: new Date().toISOString()
      })
      .eq("phone", phone.replace(/\D/g, ''))
      .or("email.is.null,email.eq.");

    if (error) {
      console.error("❌ Failed to update customer email:", error);
      return false;
    }

    
    return true;
  } catch (error) {
    console.error("💥 Error updating customer email:", error);
    return false;
  }
}