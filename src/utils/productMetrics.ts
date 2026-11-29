import type { Product, Review } from '@/types/product';

const FAKE_PRODUCT_REVIEW_IDS = new Set([
  'shop_rev_1',
  'shop_rev_2',
  'mock_rev_1',
  'mock_rev_2',
]);

export interface RealProductReviewStats {
  hasReviews: boolean;
  reviewCount: number;
  averageRating: number | null;
  reviews: Review[];
}

export function filterRealProductReviews(raw: unknown): Review[] {
  if (!Array.isArray(raw)) return [];
  const out: Review[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Review;
    const id = typeof r.id === 'string' ? r.id.trim() : '';
    if (!id || FAKE_PRODUCT_REVIEW_IDS.has(id)) continue;
    const numRating = Number(r.rating);
    if (!Number.isFinite(numRating) || numRating < 1 || numRating > 5) continue;
    const comment = typeof r.comment === 'string' ? r.comment.trim() : '';
    if (!comment) continue;
    out.push({
      id,
      userId: typeof r.userId === 'string' ? r.userId : 'customer',
      userName:
        typeof r.userName === 'string' && r.userName.trim()
          ? r.userName.trim()
          : 'Khách hàng',
      rating: Math.round(numRating * 10) / 10,
      comment,
      date: typeof r.date === 'string' && r.date ? r.date : '',
      adminReply:
        typeof r.adminReply === 'string' && r.adminReply.trim()
          ? r.adminReply.trim()
          : undefined,
      adminReplyDate:
        typeof r.adminReplyDate === 'string' && r.adminReplyDate
          ? r.adminReplyDate
          : undefined,
    });
  }
  return out;
}

export function mergeUniqueProductReviews(
  ...lists: Array<Review[] | undefined | null>
): Review[] {
  const byId = new Map<string, Review>();
  for (const list of lists) {
    const cleaned = filterRealProductReviews(list);
    for (const rev of cleaned) {
      const prev = byId.get(rev.id);
      if (!prev) {
        byId.set(rev.id, rev);
      } else {
        byId.set(rev.id, {
          ...prev,
          ...rev,
          adminReply: rev.adminReply ?? prev.adminReply,
          adminReplyDate: rev.adminReplyDate ?? prev.adminReplyDate,
        });
      }
    }
  }
  return Array.from(byId.values());
}

/**
 * Computes strictly REAL star rating from verified customer reviews (`product.reviews`).
 * Never returns a hardcoded/fake 5.0 when `reviews` is empty (`averageRating: null`).
 */
export function getRealProductReviewStats(
  product: Pick<Product, 'reviews'> | null | undefined
): RealProductReviewStats {
  const reviews = filterRealProductReviews(product?.reviews);
  const reviewCount = reviews.length;
  if (reviewCount === 0) {
    return {
      hasReviews: false,
      reviewCount: 0,
      averageRating: null,
      reviews: [],
    };
  }
  const sum = reviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
  const averageRating = Math.round((sum / reviewCount) * 10) / 10;
  return {
    hasReviews: true,
    reviewCount,
    averageRating,
    reviews,
  };
}

export function aggregateSoldCountsFromOrders(
  orders:
    | Array<{
        id?: string;
        status?: string;
        items?: Array<{
          quantity?: number;
          product?: {
            id?: string;
            baseProductId?: string;
            selectedColorId?: string;
            comboSlot1Id?: string;
            comboSlot2Id?: string;
          };
        }>;
      }>
    | null
    | undefined,
  deletedOrderIds?: Set<string>
): Record<string, number> {
  const counts: Record<string, number> = {};
  if (!Array.isArray(orders)) return counts;

  const seenOrderIds = new Set<string>();
  for (const order of orders) {
    if (!order) continue;
    const oid = typeof order.id === 'string' ? order.id.trim() : '';
    if (oid) {
      if (deletedOrderIds?.has(oid) || seenOrderIds.has(oid)) continue;
      seenOrderIds.add(oid);
    }
    const status = String(order.status || '').trim();
    if (!status || status === 'Đã hủy' || status === 'pending_payment') {
      continue;
    }

    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items) {
      if (!item || !item.product) continue;
      const qty = Math.max(1, Math.min(999, Math.round(Number(item.quantity) || 1)));
      const baseId = String(
        item.product.baseProductId || item.product.id || ''
      )
        .split('__')[0]
        .trim();
      const s1Prod = String(item.product.comboSlot1Id || '')
        .split('__')[0]
        .trim();
      const s2Prod = String(item.product.comboSlot2Id || '')
        .split('__')[0]
        .trim();

      if (s1Prod && s2Prod) {
        counts[s1Prod] = (counts[s1Prod] || 0) + qty;
        counts[s2Prod] = (counts[s2Prod] || 0) + qty;
        if (baseId && baseId.startsWith('combo_')) {
          counts[baseId] = (counts[baseId] || 0) + qty;
        }
      } else if (baseId) {
        const multiplier =
          item.product.selectedColorId === 'c_combo_2' ? 2 : 1;
        counts[baseId] = (counts[baseId] || 0) + qty * multiplier;
      }
    }
  }
  return counts;
}

export function getRealProductSoldCount(
  product: Pick<Product, 'id' | 'soldCount'> | null | undefined,
  soldMap?: Record<string, number>
): number {
  if (!product) return 0;
  const fromMap =
    soldMap && typeof soldMap[product.id] === 'number'
      ? soldMap[product.id]
      : undefined;
  const raw = fromMap !== undefined ? fromMap : Number(product.soldCount || 0);
  if (!Number.isFinite(raw) || raw < 0) return 0;
  return Math.floor(raw);
}

export function formatSoldCount(count: number): string {
  const safe = Math.max(0, Math.floor(Number(count) || 0));
  if (safe >= 1000) {
    const k = (safe / 1000).toFixed(1).replace('.', ',').replace(',0', '');
    return `${k}k`;
  }
  return String(safe);
}
