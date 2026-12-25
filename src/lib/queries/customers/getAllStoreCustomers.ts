import { DetailedCustomer } from "@/lib/types/users";
import { supabase } from "@/lib/supabase";
import { fetchAllPaged } from "@/lib/queries/utils/fetchAllPaged";

// Define proper response types
interface PaginatedCustomers {
  customers: DetailedCustomer[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  hasMore: boolean;
}

interface RawCustomerRow {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  profile_id: string | null;
  created_at: string;
  updated_at: string;
  customer_profiles:
    | {
        date_of_birth: string | null;
        gender: string | null;
        address: string | null;
        city: string | null;
        state: string | null;
        postal_code: string | null;
        country: string | null;
      }[]
    | null;
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/**
 * Turns what the owner typed into a term that matches stored data.
 * Phones are stored as 01XXXXXXXXX (normalize_phone trigger), so a number-like
 * term loses spaces, dashes and brackets, Bangla digits become ASCII, and a
 * +880 / 8801 country prefix becomes the local leading 0. "+880 17-12" → "017 12"
 * would otherwise match nothing.
 */
function toSearchTerm(raw: string | undefined): string {
  const term = (raw ?? "")
    .trim()
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
  if (!term || !/^[\d\s+\-().]+$/.test(term) || !/\d/.test(term)) return term;

  let digits = term.replace(/\D/g, "");
  if (term.startsWith("+") && digits.startsWith("880")) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith("8801")) digits = `0${digits.slice(3)}`;
  return digits;
}

/**
 * Quotes a value for a PostgREST or() filter, so commas, brackets and dots in
 * the term are read as text and not as filter syntax (an unquoted comma made
 * the whole request fail with "failed to parse logic tree").
 */
function quoteFilterValue(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** The columns needed to work out what an order counts as shopping. */
const SPEND_COLUMNS = "subtotal, discount_amount, additional_charges, status";

interface SpendFields {
  subtotal?: number | null;
  discount_amount?: number | null;
  additional_charges?: number | null;
  status?: string | null;
}

/** Same as the membership spend: goods after discount plus extra charges (not delivery or tax); cancelled and returned count nothing. */
function orderSpend(o: SpendFields): number {
  if (o.status === "cancelled" || o.status === "returned") return 0;
  return Number(o.subtotal ?? 0) - Number(o.discount_amount ?? 0) + Number(o.additional_charges ?? 0);
}

function toDetailedCustomer(
  c: RawCustomerRow,
  customerOrders: ({ created_at: string } & SpendFields)[],
): DetailedCustomer {
  const profile = (c.customer_profiles || [])[0] || null;
  return {
    id: c.id,
    name: c.name || "Unknown Customer",
    email: c.email,
    phone: c.phone || undefined,
    status: "active",
    order_count: customerOrders.length,
    total_purchase: Math.round(customerOrders.reduce((sum, o) => sum + orderSpend(o), 0) * 100) / 100,
    last_order_date: customerOrders[0]?.created_at ?? undefined,
    source: "direct",
    user_type: "customer",
    created_at: c.created_at,
    updated_at: c.updated_at,
    profile_id: c.profile_id || null,
    profile_details: profile
      ? {
          date_of_birth: profile.date_of_birth || null,
          gender: profile.gender || null,
          address_line_1: profile.address || null,
          address_line_2: null,
          city: profile.city || null,
          state: profile.state || null,
          postal_code: profile.postal_code || null,
          country: profile.country || null,
          address: profile.address || null,
        }
      : null,
  };
}

/**
 * One page of a branch's customers (stores with branches): customers with at
 * least one order in that branch, paged and searched in the database by the
 * get_branch_customer_page RPC. Order counts are that branch's orders.
 */
async function getBranchStoreCustomers(
  storeId: string,
  branchId: string,
  search: string | undefined,
  page: number,
  pageSize: number,
): Promise<PaginatedCustomers> {
  const { data, error } = await supabase.rpc("get_branch_customer_page", {
    p_store_id: storeId,
    p_branch_id: branchId,
    p_search: toSearchTerm(search) || null,
    p_offset: (page - 1) * pageSize,
    p_limit: pageSize,
  });
  if (error) throw error;

  const payload = (data ?? { total: 0, ids: [] }) as { total: number; ids: string[] };
  const totalCount = Number(payload.total) || 0;
  const totalPages = Math.ceil(totalCount / pageSize);
  const ids = payload.ids ?? [];
  if (ids.length === 0) {
    return { customers: [], totalCount, currentPage: page, totalPages, hasMore: false };
  }

  // One page of ids — a short list, safe to send.
  const [customersRes, ordersRes] = await Promise.all([
    supabase
      .from("store_customers")
      .select(
        "id, name, email, phone, profile_id, created_at, updated_at, customer_profiles!customer_profiles_store_customer_id_fkey(*)",
      )
      .in("id", ids),
    supabase
      .from("orders")
      .select(`customer_id, created_at, ${SPEND_COLUMNS}`)
      .eq("store_id", storeId)
      .eq("branch_id", branchId)
      .in("customer_id", ids)
      .order("created_at", { ascending: false }),
  ]);
  if (customersRes.error) throw customersRes.error;

  const rows = (customersRes.data ?? []) as unknown as RawCustomerRow[];
  const byId = new Map(rows.map((c) => [c.id, c]));
  const orders = (ordersRes.data ?? []) as unknown as ({ customer_id: string; created_at: string } & SpendFields)[];

  const customers = ids
    .map((id) => byId.get(id))
    .filter((c): c is RawCustomerRow => !!c)
    .map((c) => toDetailedCustomer(c, orders.filter((o) => o.customer_id === c.id)));

  return { customers, totalCount, currentPage: page, totalPages, hasMore: page < totalPages };
}

export async function getAllStoreCustomers(
  storeId: string,
  search?: string,
  page?: number,
  pageSize?: number,
  /** Stores with branches: only customers who ordered from this branch (paged lists only). */
  branchId?: string | null,
): Promise<DetailedCustomer[] | PaginatedCustomers> {
  if (!storeId) throw new Error("Store ID is required");

  if (branchId && page !== undefined && pageSize !== undefined) {
    return getBranchStoreCustomers(storeId, branchId, search, page, pageSize);
  }

  const term = toSearchTerm(search);

  try {
    // Query from store_customer_links (scoped directly by store_id) and embed
    // the linked store_customers row through the FK relationship, instead of
    // first fetching every linked customer_id and passing the whole list to
    // .in(...). For a store with hundreds of customers that .in() list built
    // a URL over 30KB, which Kong rejects with a 414 "URI too long" — the
    // customer list simply came back empty/errored for any sufficiently
    // active store, regardless of environment.
    const hasSearch = !!term;
    const embed = hasSearch
      ? "store_customers!inner!store_customer_links_customer_id_fkey"
      : "store_customers!store_customer_links_customer_id_fkey";

    let query = supabase
      .from("store_customer_links")
      .select(
        `${embed}(
          id, name, email, phone, profile_id, created_at, updated_at,
          customer_profiles!customer_profiles_store_customer_id_fkey(*)
        )`,
        { count: page !== undefined ? "exact" : undefined }
      )
      .eq("store_id", storeId);

    if (hasSearch) {
      const pattern = quoteFilterValue(`%${term}%`);
      query = query.or(
        `name.ilike.${pattern},email.ilike.${pattern},phone.ilike.${pattern}`,
        { referencedTable: "store_customers" }
      );
    }

    query = query.order("created_at", {
      ascending: false,
      referencedTable: "store_customers",
    });

    // Apply pagination if provided
    if (page !== undefined && pageSize !== undefined) {
      const offset = (page - 1) * pageSize;
      query = query.range(offset, offset + pageSize - 1);
    }

    let links: unknown[] | null;
    let count: number | null = null;

    if (page !== undefined && pageSize !== undefined) {
      const res = await query;
      if (res.error) throw res.error;
      links = res.data;
      count = res.count ?? null;
    } else {
      // Unpaginated callers (the create-order and edit-order customer pickers)
      // want every customer. A single request is capped at PGRST_DB_MAX_ROWS
      // (1000), which silently returned 1000 of 1653 for the largest store —
      // customers past that point simply could not be selected on an order.
      links = await fetchAllPaged<unknown>((from, to) =>
        query.range(from, to),
      );
    }

    const customers = (links || [])
      .map((l) => (l as unknown as { store_customers: RawCustomerRow | null }).store_customers)
      .filter((c): c is RawCustomerRow => c !== null);

    if (customers.length === 0) {
      if (page !== undefined && pageSize !== undefined) {
        return {
          customers: [],
          totalCount: count || 0,
          currentPage: page,
          totalPages: 0,
          hasMore: false,
        };
      }
      return [];
    }

    // Scoped by store_id only, not .in("customer_id", customerIds): that list
    // would be the store's entire customer set, rebuilding the same URL-length
    // problem the customer query above was fixed for. Per-customer filtering
    // (customerOrders) narrows it down after the fetch instead.
    //
    // Paged, because this is an aggregate over the store's whole order history
    // and a
    // single request stops at PGRST_DB_MAX_ROWS (1000). The largest store has
    // 1699 orders, so the newest 1000 were all that counted — every customer
    // whose orders fell outside that window showed order_count 0 and no last
    // order date, with nothing to indicate the number was wrong.
    //
    // A paged list holds at most one page of customers, so it asks only for
    // their orders: a short id list, safe in the URL. Walking the whole
    // store's history on every search keystroke was several heavy requests
    // per letter typed.
    const pageIds =
      page !== undefined && pageSize !== undefined ? customers.map((c) => c.id) : null;
    const orders = await fetchAllPaged<
      {
        id: string;
        customer_id: string | null;
        created_at: string;
      } & SpendFields
    >((from, to) => {
      let ordersQuery = supabase
        .from("orders")
        .select(`id, customer_id, created_at, ${SPEND_COLUMNS}`)
        .eq("store_id", storeId);
      if (pageIds) ordersQuery = ordersQuery.in("customer_id", pageIds);
      return ordersQuery.order("created_at", { ascending: false }).range(from, to);
    });

    // Step 4: Transform to DetailedCustomer
    const detailedCustomers: DetailedCustomer[] = customers.map((c) =>
      toDetailedCustomer(c, orders?.filter((o) => o.customer_id === c.id) || []),
    );

    // Return paginated response if page and pageSize are provided
    if (page !== undefined && pageSize !== undefined) {
      const totalCount = count || 0;
      const totalPages = Math.ceil(totalCount / pageSize);

      return {
        customers: detailedCustomers,
        totalCount,
        currentPage: page,
        totalPages,
        hasMore: page < totalPages,
      };
    }

    // Return simple array if no pagination
    return detailedCustomers;
  } catch (error) {
    console.error("Error fetching store customers:", error);
    throw error;
  }
}
