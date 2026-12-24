"use client";
import { storeBase } from "@/lib/utils/storePath";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StarRating } from "@/app/components/products/reviews/StarRating";
import { getStoreReviews, type StoreReview } from "@/lib/queries/storeReviews/getStoreReviews";
import { getAvatarProps } from "@/lib/utils/avatarColor";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";

interface CustomerReviewsTeaserProps {
  storeId: string;
  storeSlug: string;
  /** Store-wide average rating, shown on a score card next to the quotes. */
  averageRating?: number;
  /** Number of ratings behind `averageRating`; the card is hidden when 0 or missing. */
  totalRatings?: number;
}

/** Quotes longer than this get a "Read more" toggle instead of being cut off. */
const LONG_REVIEW_CHARS = 140;

/**
 * A handful of written testimonials on the homepage, distinct from
 * StoreReviewsSection (the full ratings breakdown + write-a-review flow on
 * the dedicated /reviews page) — this is a teaser only, no interaction.
 * Renders nothing if the store has no reviews with actual written text yet
 * (a rating-only review has nothing to quote).
 */
export function CustomerReviewsTeaser({
  storeId,
  storeSlug,
  averageRating,
  totalRatings,
}: CustomerReviewsTeaserProps) {
  const t = useTranslation();
  const n = useLocalNum();
  const [reviews, setReviews] = useState<StoreReview[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Over-fetch a bit since not every review has written text to quote.
    getStoreReviews(storeId, { page: 1, pageSize: 9 }).then((result) => {
      if (cancelled) return;
      setReviews(result.reviews.filter((r) => r.review_text?.trim()).slice(0, 3));
    });
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  if (!reviews || reviews.length === 0) return null;

  return (
    <section className="bg-muted/40 py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4 mb-8 sm:mb-10">
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
            {t.storeReviews.title}
          </h2>
          <Link
            href={`${storeBase(storeSlug)}/reviews`}
            className="shrink-0 text-xs sm:text-sm font-bold text-muted-foreground hover:text-foreground transition-colors"
          >
            {t.home.viewAll}
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 sm:gap-5">
          {averageRating !== undefined && !!totalRatings && totalRatings > 0 && (
            <div className="rounded-2xl bg-card border border-border p-5 sm:p-6 flex flex-col gap-1.5 justify-center">
              <p className="text-4xl sm:text-5xl font-black tracking-tight text-foreground leading-none">
                {n(averageRating.toFixed(1))}
              </p>
              <StarRating value={averageRating} size="sm" />
              <p className="text-xs text-muted-foreground">
                {t.home.reviewsBasedOn} {n(totalRatings)} {t.home.reviewsCount}
              </p>
            </div>
          )}
          {reviews.map((review) => (
            <ReviewQuoteCard key={review.id} review={review} />
          ))}
        </div>
      </div>
    </section>
  );
}

function ReviewQuoteCard({ review }: { review: StoreReview }) {
  const t = useTranslation();
  // A long review opens in a dialog instead of growing the card, so the row
  // of cards (and the score card beside them) keeps one even height.
  const [open, setOpen] = useState(false);
  const { initial, colorClass } = getAvatarProps(review.reviewer_name);
  const isLong = (review.review_text?.length ?? 0) > LONG_REVIEW_CHARS;

  const stars =
    review.rating !== null ? (
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className={`h-3.5 w-3.5 ${i <= review.rating! ? "fill-amber-400 text-amber-400" : "text-gray-200 dark:text-gray-700"}`}
          />
        ))}
      </div>
    ) : null;

  const reviewer = (
    <div className="flex items-center gap-2.5">
      <span className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${colorClass}`}>
        {initial}
      </span>
      <p className="text-[13px] font-semibold text-foreground truncate">{review.reviewer_name}</p>
    </div>
  );

  return (
    <div className="flex flex-col rounded-2xl border border-border bg-card p-5 sm:p-6">
      {stars && <div className="mb-3">{stars}</div>}
      <p className="text-sm text-foreground/80 leading-relaxed line-clamp-4">
        &ldquo;{review.review_text}&rdquo;
      </p>
      {isLong && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="mt-2 w-fit text-[13px] font-bold text-foreground underline underline-offset-4"
        >
          {t.home.aboutReadMore}
        </button>
      )}
      <div className="mt-auto pt-4">{reviewer}</div>

      {isLong && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-lg max-h-[85vh] flex flex-col w-[95vw] sm:w-full">
            <DialogHeader>
              <DialogTitle className="sr-only">{review.reviewer_name}</DialogTitle>
              {stars}
            </DialogHeader>
            <p className="flex-1 overflow-y-auto text-sm text-foreground/80 leading-relaxed whitespace-pre-line">
              &ldquo;{review.review_text}&rdquo;
            </p>
            {reviewer}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
