"use client";
import { storeHome } from "@/lib/utils/storePath";

import { useEffect, useState } from "react";
import { m } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import {
  getAllStores,
  Store,
  StoreResult,
} from "@/lib/queries/stores/getallStores";
import { getStoreMediaUrl } from "@/lib/utils/store/storeMediaCache";

export default function AllStores() {
  const [stores, setStores] = useState<Store[]>([]);
  const [totalStores, setTotalStores] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Pagination state
  const [page, setPage] = useState(0); // current page
  const limit = 10; // stores per page

  const fetchStores = async (page: number) => {
    setLoading(true);
    try {
      const offset = page * limit;
      const data: StoreResult = await getAllStores(limit, offset);

      setStores(data.stores);
      setTotalStores(data.total);
      setError(null);
    } catch (err) {
      console.error(err);
      setError("Failed to load stores");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStores(page);
  }, [page]);

  const handlePrev = () => {
    if (page > 0) setPage((prev) => prev - 1);
  };

  const handleNext = () => {
    if ((page + 1) * limit < totalStores) setPage((prev) => prev + 1);
  };

  if (loading) return <p className="text-center py-10">Loading stores...</p>;
  if (error) return <p className="text-center py-10 text-red-500">{error}</p>;
  if (!stores.length)
    return <p className="text-center py-10">No stores available</p>;

  return (
    <section className="relative overflow-hidden px-4 py-12 md:px-8 md:py-16">
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 -z-10 h-96 w-3xl -translate-x-1/2 rounded-full bg-chart-2/15 blur-3xl" />
      <div className="container mx-auto text-center mb-12 md:mb-16">
        {/* The page's only H1 — this component renders the whole /stores page. */}
        <m.h1
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-4xl md:text-6xl font-extrabold tracking-tight mb-4"
        >
          Featured Stores
        </m.h1>
        <m.p
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto"
        >
          Check out some of the amazing stores created by our Store Owners.
          <br />
        </m.p>
      </div>

      <m.div
        className="grid md:grid-cols-3 lg:grid-cols-4 gap-5 max-w-7xl mx-auto"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true }}
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: 0.1 } },
        }}
      >
        {stores.map((store) => (
          <m.div
            key={store.id}
            variants={{
              hidden: { opacity: 0, y: 20 },
              visible: { opacity: 1, y: 0 },
            }}
            whileHover={{ y: -4 }}
            whileTap={{ scale: 0.98 }}
            transition={{ type: "spring", stiffness: 300 }}
          >
            <Link
              href={`${storeHome(store.store_slug)}`}
              className="relative flex flex-col items-center rounded-3xl border border-border/70 bg-card p-6 cursor-pointer transition-all hover:border-chart-2/50 hover:shadow-xl hover:shadow-chart-2/5"
            >
              {/* {store.is_active && (
                <div className="absolute top-3 right-3 bg-green-500 text-white px-2 py-1 rounded-full text-xs font-bold z-10">
                  Active
                </div>
              )} */}

              {store.logo_url ? (
                <div className="relative w-24 h-24 mb-4 rounded-full overflow-hidden ring-4 ring-chart-2/15">
                  <Image
                    src={getStoreMediaUrl(store.logo_url)}
                    alt={store.store_name}
                    fill
                    className="rounded-full object-cover"
                    sizes="96px"
                  />
                </div>
              ) : (
                <div className="w-24 h-24 rounded-full bg-chart-2 text-background flex items-center justify-center font-bold text-2xl mb-4">
                  {store.store_name.charAt(0).toUpperCase()}
                </div>
              )}

              <h3 className="text-lg md:text-xl font-bold text-foreground mb-1 text-center">
                {store.store_name}
              </h3>
              <p className="text-sm text-muted-foreground text-center">
                @{store.store_slug}
              </p>
            </Link>
          </m.div>
        ))}
      </m.div>

      {/* Pagination Buttons */}
      {/* Pagination info and buttons */}
      <div className="flex flex-col items-center mt-10 gap-4">
        {/* Showing items info */}
        <div className="text-lg font-semibold">
          Showing <strong>{page * limit + 1}</strong> –{" "}
          <strong>{Math.min((page + 1) * limit, totalStores)}</strong> of{" "}
          <strong>{totalStores}</strong> stores
        </div>

        {/* Pagination buttons */}
        <div className="flex gap-4 mt-2">
          <button
            onClick={handlePrev}
            disabled={page === 0}
            className="rounded-full bg-chart-2 px-6 py-2 font-semibold text-background disabled:opacity-40"
          >
            Previous
          </button>
          <button
            onClick={handleNext}
            disabled={(page + 1) * limit >= totalStores}
            className="rounded-full bg-chart-2 px-6 py-2 font-semibold text-background disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}
