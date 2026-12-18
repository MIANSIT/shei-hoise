"use server";
/* eslint-disable @typescript-eslint/no-explicit-any */
// lib/queries/customers/getCustomerByPhone.ts - FIXED VERSION
import { supabaseAdmin } from "@/lib/supabase/admin";
import { normalizePhone } from "@/lib/utils/normalizePhone";

interface CustomerProfile {
  id: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
}

interface StoreLink {
  store_id: string;
  stores: {
    id: string;
    store_slug: string;
    store_name: string;
  } | null;
}

export interface StoreCustomer {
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

export async function getCustomerByPhone(phone: string, store_slug?: string): Promise<StoreCustomer | null> {
  try {
    

    if (!phone || phone.trim() === '') {
      console.error("❌ Phone is required");
      return null;
    }

    // Same shape the database stores (01712345678 for 8801712345678 etc.)
    const cleanedPhone = normalizePhone(phone);
    if (!cleanedPhone) return null;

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
      .eq("phone", cleanedPhone)
      .maybeSingle();

    if (customerError) {
      console.error("❌ Error fetching customer by phone:", {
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
    console.error("💥 Unexpected error in getCustomerByPhone:", {
      message: error.message,
      stack: error.stack
    });
    return null;
  }
}