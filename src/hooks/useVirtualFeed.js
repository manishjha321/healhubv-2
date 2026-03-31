/**
 * useVirtualFeed.js — PRODUCTION v2
 * Place at: src/hooks/useVirtualFeed.js
 *
 * BUG FIXED vs previous version:
 *
 *   BUG — loadMore() called as a side effect in the render body
 *     Previous code called loadMore() directly during render phase:
 *       const lastItem = virtualItems[virtualItems.length - 1];
 *       if (lastItem && lastItem.index >= posts.length && hasMore && !loadingPosts) {
 *         loadMore(); // ← WRONG: side effect in render
 *       }
 *     In React Strict Mode (dev), renders fire twice — this triggered loadMore()
 *     twice per sentinel appearance, causing duplicate page loads.
 *     Even in production, calling state-changing functions during render is
 *     undefined behavior per React's rules (can cause tearing, infinite loops).
 *     Fix: moved the sentinel detection into a useEffect.
 *
 * KEPT UNCHANGED:
 *   - @tanstack/react-virtual virtualization (constant ~15 DOM nodes regardless of list size)
 *   - measureElement for variable-height PostCards
 *   - Sentinel item pattern (no scroll event listeners)
 *   - All returned values
 */

import { useRef, useCallback, useEffect } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useFeedContext } from "../context/FeedContext";

/**
 * @param {object} options
 * @param {number} options.estimatedItemHeight — estimated PostCard height px (default 180)
 * @param {number} options.overscan            — items rendered outside viewport (default 5)
 */
export function useVirtualFeed({
  estimatedItemHeight = 180,
  overscan            = 5,
} = {}) {
  const { posts, hasMore, loadMore, loadingPosts } = useFeedContext();

  const parentRef = useRef(null);

  const itemCount = posts.length + (hasMore ? 1 : 0); // +1 for loader sentinel

  const virtualizer = useVirtualizer({
    count:            itemCount,
    getScrollElement: () => parentRef.current,
    estimateSize:     () => estimatedItemHeight,
    overscan,
    // Measure actual rendered heights for variable-height PostCards.
    // Without this, scroll position jumps when scrolling back up.
    measureElement:
      typeof window !== "undefined" && window.ResizeObserver
        ? (el) => el.getBoundingClientRect().height
        : undefined,
  });

  const virtualItems = virtualizer.getVirtualItems();

  // BUG FIX — sentinel detection moved from render body into useEffect.
  // useEffect runs after render, not during it — safe for side effects.
  useEffect(() => {
    const lastItem = virtualItems[virtualItems.length - 1];
    if (lastItem && lastItem.index >= posts.length && hasMore && !loadingPosts) {
      loadMore();
    }
  }, [virtualItems, posts.length, hasMore, loadingPosts, loadMore]);

  const isLoaderRow = useCallback(
    (index) => index >= posts.length,
    [posts.length]
  );

  return {
    parentRef,
    virtualizer,
    virtualItems,
    totalSize:      virtualizer.getTotalSize(),
    measureElement: virtualizer.measureElement,
    isLoaderRow,
    posts,
  };
}