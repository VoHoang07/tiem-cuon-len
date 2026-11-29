import {
    ComboSlotSelector,
    ComboStudioLiveView,
    stripDecorativeEmojis,
} from '@/components/ComboStudioLiveView';
import { ProductCard } from '@/components/ProductCard';
import { PUBLIC_SHOP_URL, ShareModal } from '@/components/ShareModal';
import { VintageGiftCardPreview } from '@/components/VintageGiftCardPreview';
import {
    PD_ADD_TO_CART,
    PD_GO_BACK,
    PD_NOT_FOUND,
    PD_REVIEWS,
} from '@/constants/strings';
import { COLORS, SHADOWS, SPACING } from '@/constants/theme';
import {
    buildCuratedComboProducts,
    getComboSlotCandidates,
    getCuratedComboDefinition,
    getCuratedComboMemberModelChips,
    isCuratedComboProductId,
} from '@/data/comboCatalog';
import { useAuth } from '@/store/AuthContext';
import { useChat } from '@/store/ChatContext';
import { useOrders } from '@/store/OrderContext';
import { useShop } from '@/store/ShopContext';
import {
    Product,
    ProductAccessoryOption,
    ProductColorOption,
    ProductGalleryItem,
    Review,
} from '@/types/product';
import {
    getProductColorOptionsWithCombo,
    isComboColorOption,
    resolveComboPricingForSelection,
} from '@/utils/comboPricing';
import { ComboSlotCandidate } from '@/utils/comboStudioComposer';
import { formatVND } from '@/utils/formatCurrency';
import { getCategoryEmoji, getCategoryLabel } from '@/utils/getCategoryEmoji';
import {
    formatSoldCount,
    getRealProductReviewStats,
    getRealProductSoldCount,
} from '@/utils/productMetrics';
import { recordSecurityAudit } from '@/utils/securityGuard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
    Check,
    ChevronLeft,
    ChevronRight,
    Clock,
    Edit3,
    Gift,
    Heart,
    MessageCircle,
    MessageSquare,
    Minus,
    Package,
    Plus,
    Share2,
    ShieldCheck,
    ShoppingBag,
    ShoppingCart,
    Sparkles,
    Star,
    Trash2,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    Alert,
    Image,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const PD_BUY_NOW = 'Mua ngay';
const MAX_WIDTH = 1040;
export const DEFAULT_GIFT_BOX_IMAGE = '/gift-box-ver2.jpg';

function resolveImgUri(src: any): string | null {
  if (!src) return null;
  if (typeof src === 'string') return src;
  if (typeof src === 'object') {
    if (typeof src.uri === 'string') return src.uri;
    if (typeof src.default === 'string') return src.default;
    if (src.default && typeof src.default.uri === 'string') {
      return src.default.uri;
    }
  }
  return null;
}

function formatColorOptionName(raw?: string | null): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  return cleaned
    .split(/\s+/)
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

function formatCompactSavings(amount: number): string {
  const n = Math.max(0, Math.round(Number(amount) || 0));
  if (n >= 1000 && n % 1000 === 0) {
    return `${Math.round(n / 1000)}k`;
  }
  return formatVND(n);
}

export default function ProductDetailScreen() {
  const {
    id,
    editCartItemId,
    initialColorId,
    initialAccessoryId,
    initialQty,
    initialGiftNote,
  } = useLocalSearchParams<{
    id: string;
    editCartItemId?: string;
    initialColorId?: string;
    initialAccessoryId?: string;
    initialQty?: string;
    initialGiftNote?: string;
  }>();
  const router = useRouter();
  const {
    products,
    productSoldCounts,
    toggleFavorite,
    isFavorite,
    addToCart,
    removeFromCart,
    updateCartQuantity,
    updateCartItemPackaging,
    addReview,
    removeProductReview,
    replyToProductReview,
    removeProduct,
    cartCount,
    ensureProductVariantsHydrated,
  } = useShop();
  const { user, role, isAuthenticated } = useAuth();
  const { openChatWithProduct } = useChat();
  const { orders } = useOrders();

  const { width: rawWindowWidth } = useWindowDimensions();
  const [webViewportWidth, setWebViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' && window.innerWidth > 0
      ? window.innerWidth
      : 390
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const syncWidth = () => {
      const w =
        window.innerWidth || document.documentElement?.clientWidth || 390;
      setWebViewportWidth(w);
    };
    syncWidth();
    window.addEventListener('resize', syncWidth);
    window.addEventListener('orientationchange', syncWidth);
    return () => {
      window.removeEventListener('resize', syncWidth);
      window.removeEventListener('orientationchange', syncWidth);
    };
  }, []);

  const windowWidth =
    Platform.OS === 'web'
      ? webViewportWidth
      : rawWindowWidth > 0
      ? rawWindowWidth
      : 390;
  // Strict lg breakpoint (>= 1024px) so mobile & tablets ALWAYS render 1-column vertical layout
  const isDesktop = windowWidth >= 1024;
  const isMobile = windowWidth < 640;

  const [quantity, setQuantity] = useState(1);
  const [selectedColorId, setSelectedColorId] = useState<string | null>(null);
  const [selectedAccessoryId, setSelectedAccessoryId] = useState<string | null>(null);
  const [giftCardNote, setGiftCardNote] = useState('');
  const [comboNote, setComboNote] = useState('');
  const [slot1Id, setSlot1Id] = useState<string | null>(null);
  const [slot2Id, setSlot2Id] = useState<string | null>(null);
  const [activeGalleryIndex, setActiveGalleryIndex] = useState(0);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [adminReplyInput, setAdminReplyInput] = useState('');
  const [showShareModal, setShowShareModal] = useState(false);
  const thumbScrollRef = useRef<ScrollView | null>(null);
  const mainSwipeRef = useRef<{ startX: number; startY: number }>({
    startX: 0,
    startY: 0,
  });
  const thumbDragRef = useRef<{
    isDown: boolean;
    startX: number;
    scrollLeft: number;
    moved: boolean;
  }>({ isDown: false, startX: 0, scrollLeft: 0, moved: false });

  const product = useMemo(() => {
    const direct = products.find((p) => p.id === id);
    if (direct) return direct;
    if (isCuratedComboProductId(String(id))) {
      const built = buildCuratedComboProducts(products).find((p) => p.id === id);
      if (built) {
        return {
          ...built,
          soldCount: productSoldCounts[built.id] || 0,
        };
      }
    }
    return undefined;
  }, [products, productSoldCounts, id]);

  const productReviewStats = useMemo(
    () => getRealProductReviewStats(product),
    [product?.reviews]
  );
  const productSoldCount = useMemo(
    () => getRealProductSoldCount(product, productSoldCounts),
    [product, productSoldCounts]
  );
  const curatedComboDef = useMemo(
    () => getCuratedComboDefinition(product?.id),
    [product?.id]
  );

  useEffect(() => {
    const parsedQty = Math.max(1, Math.min(99, Number(initialQty) || 1));
    setQuantity(parsedQty);
    setSelectedColorId(initialColorId ? String(initialColorId) : null);
    setSelectedAccessoryId(
      initialAccessoryId ? String(initialAccessoryId) : null
    );
    setGiftCardNote(initialGiftNote ? String(initialGiftNote) : '');
    setActiveGalleryIndex(0);
    setShowReviewForm(false);
    if (id && !isCuratedComboProductId(String(id))) {
      void ensureProductVariantsHydrated(String(id));
    }
  }, [
    id,
    initialColorId,
    initialAccessoryId,
    initialQty,
    initialGiftNote,
    ensureProductVariantsHydrated,
  ]);

  const colorOptions: ProductColorOption[] = useMemo(
    () => getProductColorOptionsWithCombo(product),
    [product]
  );
  const effectiveActiveColorId =
    selectedColorId ?? colorOptions[0]?.id ?? null;
  const { slot1Candidates, slot2Candidates, defaultSlot1, defaultSlot2 } =
    useMemo(
      () =>
        getComboSlotCandidates(product, effectiveActiveColorId, products),
      [product, effectiveActiveColorId, products]
    );
  const selectedSlot1 = useMemo(
    () =>
      slot1Candidates.find((c) => c.id === slot1Id) || defaultSlot1 || null,
    [slot1Candidates, slot1Id, defaultSlot1]
  );
  const selectedSlot2 = useMemo(
    () =>
      slot2Candidates.find((c) => c.id === slot2Id) || defaultSlot2 || null,
    [slot2Candidates, slot2Id, defaultSlot2]
  );

  useEffect(() => {
    setSlot1Id(defaultSlot1?.id || null);
    setSlot2Id(defaultSlot2?.id || null);
    if (defaultSlot1 && defaultSlot2) {
      const l1 = stripDecorativeEmojis(defaultSlot1.label) || defaultSlot1.label;
      const l2 = stripDecorativeEmojis(defaultSlot2.label) || defaultSlot2.label;
      setComboNote(`${l1} + ${l2}`);
    }
  }, [id, effectiveActiveColorId, defaultSlot1?.id, defaultSlot2?.id]);

  const singleModelOptions: ProductColorOption[] = useMemo(() => {
    if (product && isCuratedComboProductId(product.id)) {
      const memberChips = getCuratedComboMemberModelChips(product.id, products);
      return memberChips.map((chipName, idx) => ({
        id: `member_chip_${idx}`,
        name: chipName,
        hex: '#D97706',
      }));
    }
    return colorOptions.filter((c) => !isComboColorOption(c));
  }, [colorOptions, product, products]);
  const accessoryOptions: ProductAccessoryOption[] = useMemo(
    () => [
      {
        id: 'no_box',
        name: 'Tự dùng / Tiêu chuẩn',
        emoji: '🛍️',
        priceDelta: 0,
        description:
          'Bọc chống sốc cẩn thận, tối ưu chi phí cho bạn mua về tự decor/dùng.',
      },
      {
        id: 'gift_box_letter',
        name: 'Set Quà Tặng Đặc Biệt',
        emoji: '🎁',
        priceDelta: 25000,
        description:
          'Hộp carton nắp gài vintage, lót rơm thơm, thiệp viết tay & tặng kèm 1 quà len mini bí mật.',
      },
    ],
    []
  );

  // Build clean gallery from all distinct color variant photos + extra gallery angles + default Gift Box slide
  const galleryItems: ProductGalleryItem[] = useMemo(() => {
    if (!product) return [];

    const items: ProductGalleryItem[] = [];
    const c0 = colorOptions[0];
    const a0 = accessoryOptions[0];

    // 1. Always put the dedicated Cover Photo (Trang Bìa) first if it differs from the first color option's photo
    if (product.image && (!c0?.image || c0.image !== product.image)) {
      items.push({
        id: 'g_cover',
        label: 'Ảnh bìa',
        angleTag: 'Ảnh bìa',
        image: product.image,
        zoomMode: 'normal',
      });
    }

    if (colorOptions.length > 0) {
      colorOptions.forEach((c, idx) => {
        const img = c.image || product.image;
        if (img) {
          const lowerName = (c.name || '').toLowerCase();
          const isGiftNamed =
            lowerName.includes('hộp quà') ||
            lowerName.includes('thư tay') ||
            lowerName.includes('set quà');
          items.push({
            id: `g_color_${c.id || idx}`,
            label: isGiftNamed ? '🎁 Set Quà Tặng Đặc Biệt' : c.name,
            angleTag: isGiftNamed ? '🎁 Set Quà Tặng Đặc Biệt' : c.name,
            image: isGiftNamed ? DEFAULT_GIFT_BOX_IMAGE : img,
            colorId: isGiftNamed ? undefined : c.id,
            accessoryId: isGiftNamed ? 'gift_box_letter' : undefined,
            zoomMode: 'normal',
          });
        }
      });
    }

    if (items.length === 0 && product.image) {
      items.push({
        id: 'g_main',
        label: c0 ? c0.name : 'Góc chính',
        angleTag: c0 ? c0.name : 'Góc chính',
        image: product.image,
        colorId: c0?.id,
        accessoryId: a0?.id,
        zoomMode: 'normal',
      });
    }

    if (product.gallery && product.gallery.length > 0) {
      product.gallery.forEach((g, idx) => {
        if (g.image && g.zoomMode !== 'closeup') {
          const lowerLabel = `${g.label || ''} ${g.angleTag || ''}`.toLowerCase();
          const isGiftGallery =
            g.accessoryId === 'gift_box_letter' ||
            lowerLabel.includes('hộp quà') ||
            lowerLabel.includes('thư tay') ||
            lowerLabel.includes('set quà') ||
            String(g.image).includes('gift-box');
          items.push({
            ...g,
            id: g.id || `g_extra_${idx}`,
            label: isGiftGallery ? '🎁 Set Quà Tặng Đặc Biệt' : g.label,
            angleTag: isGiftGallery ? '🎁 Set Quà Tặng Đặc Biệt' : g.angleTag,
            image: isGiftGallery ? DEFAULT_GIFT_BOX_IMAGE : g.image,
            accessoryId: isGiftGallery ? 'gift_box_letter' : g.accessoryId,
          });
        }
      });
    }

    // Always ensure every product has the default Gift Box + Thank You Card slide
    const hasGiftBoxSlide = items.some(
      (it) => it.accessoryId === 'gift_box_letter' || it.id === 'g_gift_box_default'
    );
    if (!hasGiftBoxSlide) {
      items.push({
        id: 'g_gift_box_default',
        label: '🎁 Set Quà Tặng Đặc Biệt',
        angleTag: '🎁 Set Quà Tặng Đặc Biệt',
        image: DEFAULT_GIFT_BOX_IMAGE,
        accessoryId: 'gift_box_letter',
        zoomMode: 'normal',
      });
    }

    return items;
  }, [product, colorOptions, accessoryOptions]);

  useEffect(() => {
    if (!initialColorId || galleryItems.length === 0) return;
    const matchIdx = galleryItems.findIndex(
      (g) => g.colorId === String(initialColorId) && g.zoomMode !== 'closeup'
    );
    if (matchIdx !== -1) {
      setActiveGalleryIndex(matchIdx);
    }
  }, [initialColorId, galleryItems]);

  useEffect(() => {
    if (!thumbScrollRef.current) return;
    const targetX = Math.max(0, activeGalleryIndex * 74 - 140);
    try {
      thumbScrollRef.current.scrollTo({ x: targetX, animated: true });
    } catch {
      // ignore
    }
  }, [activeGalleryIndex]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return products
      .filter((p) => p.category === product.category && p.id !== product.id)
      .slice(0, 4);
  }, [products, product]);

  const activeVariantNameForAudit = useMemo(() => {
    const matched =
      colorOptions.find((c) => c.id === selectedColorId) ??
      colorOptions[0] ??
      null;
    return matched?.name || product?.color || '';
  }, [colorOptions, selectedColorId, product?.color]);

  const latestAuditMetaRef = useRef({
    productName: '',
    variant: '',
    price: 0,
    userEmail: '' as string | undefined,
    userId: '' as string | undefined,
    userName: '' as string | undefined,
    isAdmin: false,
  });

  useEffect(() => {
    latestAuditMetaRef.current = {
      productName: product?.name || '',
      variant: activeVariantNameForAudit,
      price: product?.price || 0,
      userEmail: user?.email,
      userId: user?.id,
      userName: user?.name,
      isAdmin: role === 'admin',
    };
  }, [
    product?.name,
    product?.price,
    activeVariantNameForAudit,
    user?.email,
    user?.id,
    user?.name,
    role,
  ]);

  useEffect(() => {
    if (!product?.id || !product?.name || role === 'admin') return;
    const viewedAtMs = Date.now();
    const productIdStr = String(product.id);

    void recordSecurityAudit({
      eventType: 'PRODUCT_VIEW',
      severity: 'INFO',
      path: `/product/${productIdStr}`,
      method: 'VIEW_PRODUCT',
      userEmail: user?.email,
      userId: user?.id,
      customerName: user?.name,
      isAdminActor: false,
      dedupeKey: `prod_view_${productIdStr}`,
      dedupeWindowMs: 30_000,
      details: {
        productId: productIdStr,
        productName: product.name,
        variant: activeVariantNameForAudit || undefined,
        price: product.price,
      },
    });

    return () => {
      const dwellSec = Math.round((Date.now() - viewedAtMs) / 1000);
      const snap = latestAuditMetaRef.current;
      if (!snap.isAdmin && dwellSec >= 10 && snap.productName) {
        void recordSecurityAudit({
          eventType: 'PRODUCT_ENGAGED',
          severity: 'INFO',
          path: `/product/${productIdStr}`,
          method: 'DWELL_TIME',
          userEmail: snap.userEmail,
          userId: snap.userId,
          customerName: snap.userName,
          isAdminActor: false,
          dedupeKey: `prod_dwell_${productIdStr}`,
          dedupeWindowMs: 15_000,
          details: {
            productId: productIdStr,
            productName: snap.productName,
            variant: snap.variant || undefined,
            price: snap.price,
            durationSec: Math.min(dwellSec, 1800),
          },
        });
      }
    };
  }, [product?.id]);

  if (!product) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.notFound}>
          <Text style={styles.notFoundText}>{PD_NOT_FOUND}</Text>
          <TouchableOpacity
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/');
            }}>
            <Text style={styles.backLink}>{PD_GO_BACK}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const activeColor: ProductColorOption | null =
    colorOptions.find((c) => c.id === selectedColorId) ?? colorOptions[0] ?? null;
  const activeAccessory: ProductAccessoryOption =
    accessoryOptions.find((a) => a.id === selectedAccessoryId) ??
    accessoryOptions[0];

  const safeGalleryIndex =
    activeGalleryIndex >= 0 && activeGalleryIndex < galleryItems.length
      ? activeGalleryIndex
      : 0;
  const currentGalleryItem: ProductGalleryItem | undefined =
    galleryItems[safeGalleryIndex];

  const handleSelectGalleryIndex = (idx: number) => {
    setActiveGalleryIndex(idx);
    const item = galleryItems[idx];
    if (item?.colorId) setSelectedColorId(item.colorId);
    if (item?.accessoryId === 'gift_box_letter') {
      setSelectedAccessoryId('gift_box_letter');
    }
  };

  const handleSelectColor = (colorOpt: ProductColorOption) => {
    setSelectedColorId(colorOpt.id);
    const matchIdx = galleryItems.findIndex(
      (g) => g.colorId === colorOpt.id && g.zoomMode !== 'closeup'
    );
    if (matchIdx !== -1) {
      setActiveGalleryIndex(matchIdx);
    }
  };

  const handleSelectAccessory = (accOpt: ProductAccessoryOption) => {
    setSelectedAccessoryId(accOpt.id);
    if (accOpt.id === 'gift_box_letter') {
      const giftIdx = galleryItems.findIndex(
        (g) =>
          g.accessoryId === 'gift_box_letter' || g.id === 'g_gift_box_default'
      );
      if (giftIdx !== -1) {
        setActiveGalleryIndex(giftIdx);
      }
    } else if (
      currentGalleryItem?.accessoryId === 'gift_box_letter' ||
      currentGalleryItem?.id === 'g_gift_box_default'
    ) {
      const colorIdx = activeColor
        ? galleryItems.findIndex(
            (g) => g.colorId === activeColor.id && g.zoomMode !== 'closeup'
          )
        : 0;
      setActiveGalleryIndex(colorIdx !== -1 ? colorIdx : 0);
    }
  };

  const accessoryDelta = activeAccessory?.priceDelta ?? 0;
  const isComboActive = isComboColorOption(activeColor);

  const singleRefPrice =
    singleModelOptions[0]?.price && Number(singleModelOptions[0].price) > 0
      ? Number(singleModelOptions[0].price)
      : product.price;

  const comboPricing = resolveComboPricingForSelection({
    productId: product.id,
    colorOption: activeColor,
    slot1UnitPrice: selectedSlot1?.unitPrice,
    slot2UnitPrice: selectedSlot2?.unitPrice,
    fallbackUnitPrice: singleRefPrice,
  });

  const baseVariantPrice = comboPricing.unitPrice;
  const effectivePrice = baseVariantPrice + accessoryDelta;
  const comboSavings = isComboActive ? comboPricing.savings : 0;
  const resolvedColorDisplayName =
    isComboActive && comboNote.trim()
      ? `${stripDecorativeEmojis(activeColor?.name) || 'Combo 2 Mẫu'}: ${comboNote.trim()}`.slice(0, 78)
      : activeColor?.name ?? product.color;

  const buildVariantProduct = (): Product => {
    const colorId = activeColor?.id ?? 'c1';
    const accId = activeAccessory?.id ?? 'no_box';
    const isGiftSet = accId === 'gift_box_letter';
    const slotSuffix =
      isComboActive && selectedSlot1?.id && selectedSlot2?.id
        ? `__pair_${selectedSlot1.id}_${selectedSlot2.id}`
        : '';
    const variantId = `${product.id}__${colorId}__${accId}${slotSuffix}`;
    return {
      ...product,
      id: variantId,
      baseProductId: product.id,
      color: resolvedColorDisplayName,
      selectedColorId: activeColor?.id,
      selectedColorName: resolvedColorDisplayName,
      selectedColorHex: activeColor?.hex,
      selectedAccessoryId: accId,
      selectedAccessoryName: isGiftSet
        ? 'Set Quà Tặng Đặc Biệt (+25.000₫)'
        : 'Tự dùng / Tiêu chuẩn',
      selectedAccessoryEmoji: activeAccessory?.emoji,
      comboSlot1Id: isComboActive ? selectedSlot1?.id : undefined,
      comboSlot2Id: isComboActive ? selectedSlot2?.id : undefined,
      giftCardNote: isGiftSet ? giftCardNote.trim() : undefined,
      image:
        (isComboActive && selectedSlot1?.image) ||
        activeColor?.image ||
        product.image,
      price: effectivePrice,
    };
  };

  const fav = isFavorite(product.id);
  const isAdmin = role === 'admin';
  const hasCompletedOrderForProduct = orders.some(
    (o) =>
      o.status === 'Hoàn thành' &&
      o.items.some((item) => {
        const bId = String(
          item.product.baseProductId || item.product.id
        ).split('__')[0];
        const s1 = String(item.product.comboSlot1Id || '').split('__')[0];
        const s2 = String(item.product.comboSlot2Id || '').split('__')[0];
        return bId === product.id || s1 === product.id || s2 === product.id;
      })
  );
  const canReview = isAdmin || (role === 'customer' && hasCompletedOrderForProduct);

  const submitReview = () => {
    if (!reviewText.trim()) {
      Alert.alert('Thiếu nội dung', 'Vui lòng nhập nội dung đánh giá.');
      return;
    }

    const newReview: Review = {
      id: `review_${Date.now()}`,
      userId: user?.email ?? 'anonymous',
      userName: user?.name ?? 'Khách hàng',
      rating: reviewRating,
      comment: reviewText.trim(),
      date: new Date().toISOString(),
    };

    addReview(product.id, newReview);
    setReviewText('');
    setReviewRating(5);
    setShowReviewForm(false);
    Alert.alert(
      '🎉 Cảm ơn bạn đã đánh giá!',
      'Để nhận thêm Voucher 25.000₫ (Đăng Story/Video khui quà trên FB, IG hoặc TikTok gắn link web) hoặc 15.000₫ (Follow + Share bài Fanpage), bạn ghé trang Chi tiết Đơn hàng đã hoàn thành để gửi ảnh màn hình nhận mã riêng nhé!'
    );
    };

  const maxOrderQty =
    product.isMadeToOrder !== false ? 99 : Math.max(1, product.quantity);

  const handleAddToCart = async () => {
    if (product.isMadeToOrder === false && quantity > product.quantity) {
      Alert.alert('Không đủ hàng', `Chỉ còn ${product.quantity} sản phẩm trong kho.`);
      return;
    }
    const nextVariant = buildVariantProduct();
    if (editCartItemId) {
      if (editCartItemId === nextVariant.id) {
        updateCartQuantity(nextVariant.id, quantity);
        updateCartItemPackaging(
          nextVariant.id,
          activeAccessory?.id === 'gift_box_letter',
          giftCardNote.trim()
        );
      } else {
        removeFromCart(String(editCartItemId));
        await addToCart(nextVariant, quantity);
      }
      router.push('/cart');
      return;
    }
    await addToCart(nextVariant, quantity);
    router.push('/cart');
  };

  const handleBuyNow = () => {
    if (product.isMadeToOrder === false && quantity > product.quantity) {
      Alert.alert('Không đủ hàng', `Chỉ còn ${product.quantity} sản phẩm trong kho.`);
      return;
    }
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    const isGiftSet = activeAccessory?.id === 'gift_box_letter';
    router.push({
      pathname: '/checkout',
      params: {
        mode: 'buy_now',
        productId: product.id,
        quantity: String(quantity),
        selectedColorId: activeColor?.id ?? '',
        selectedColor: resolvedColorDisplayName,
        selectedAccessoryId: activeAccessory?.id ?? 'no_box',
        selectedAccessory: isGiftSet
          ? '🎁 Set Quà Tặng Đặc Biệt (+25.000₫)'
          : '🛍️ Tự dùng / Tiêu chuẩn',
        giftCardNote: isGiftSet ? giftCardNote.trim() : '',
        comboSlot1Id: isComboActive ? selectedSlot1?.id ?? '' : '',
        comboSlot2Id: isComboActive ? selectedSlot2?.id ?? '' : '',
        unitPrice: String(effectivePrice),
        },
        });
  };

  const handleDelete = () => {
    if (Platform.OS === 'web') {
      removeProduct(product.id);
      router.replace('/');
      return;
    }
    Alert.alert(
      'Xác nhận xóa',
      `Bạn có chắc chắn muốn xóa sản phẩm "${product.name}"?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            removeProduct(product.id);
            router.replace('/');
          },
        },
      ]
    );
  };

  const isCloseupZoom = currentGalleryItem?.zoomMode === 'closeup';
  const isShowingGiftBoxSlide =
    currentGalleryItem?.accessoryId === 'gift_box_letter' ||
    currentGalleryItem?.id === 'g_gift_box_default';
  const showLiveComboStudio =
    isComboActive &&
    !isShowingGiftBoxSlide &&
    Boolean(selectedSlot1 || selectedSlot2);
  const activeDisplayImage =
    currentGalleryItem?.image || activeColor?.image || product.image;
  const relatedNumColumns = windowWidth >= 900 ? 4 : windowWidth >= 620 ? 3 : 2;

  const handleRandomizeComboPair = () => {
    if (slot1Candidates.length === 0 && slot2Candidates.length === 0) return;
    const next1 =
      slot1Candidates[Math.floor(Math.random() * slot1Candidates.length)] ||
      selectedSlot1;
    const pool2 =
      slot2Candidates.length > 1
        ? slot2Candidates.filter((c) => c.id !== next1?.id)
        : slot2Candidates;
    const next2 =
      pool2[Math.floor(Math.random() * pool2.length)] || selectedSlot2;
    if (next1) setSlot1Id(next1.id);
    if (next2) setSlot2Id(next2.id);
    if (next1 && next2) {
      const l1 = stripDecorativeEmojis(next1.label) || next1.label;
      const l2 = stripDecorativeEmojis(next2.label) || next2.label;
      setComboNote(`${l1} + ${l2}`);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* 1. Sticky Glassmorphism Top Navigation Bar */}
      <View
        style={[
          styles.stickyTopHeader,
          Platform.OS === 'web'
            ? ({
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
              } as any)
            : null,
        ]}>
        <View style={[styles.topBarInner, isMobile && styles.topBarInnerMobile]}>
          <View style={styles.topBarLeft}>
            <TouchableOpacity
              style={styles.backBtn}
              activeOpacity={0.82}
              onPress={() => {
                if (router.canGoBack()) router.back();
                else router.replace('/');
              }}>
              <ChevronLeft size={16} color="#5C3A28" />
              <Text style={styles.backBtnText}>Quay lại</Text>
            </TouchableOpacity>

            {!isMobile && (
              <View style={styles.breadcrumbRow}>
                <Text style={styles.breadcrumbSep}>/</Text>
                <TouchableOpacity onPress={() => router.replace('/')}>
                  <Text style={styles.breadcrumbLink}>Trang chủ</Text>
                </TouchableOpacity>
                <Text style={styles.breadcrumbSep}>›</Text>
                <Text style={styles.breadcrumbCat}>
                  {getCategoryLabel(product.category)}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.topBarRight}>
            {isAdmin ? (
              <TouchableOpacity
                style={styles.sharePillBtn}
                onPress={() => setShowShareModal(true)}
                activeOpacity={0.8}>
                <Share2 size={15} color="#5C3A28" />
                <Text style={styles.sharePillText}>Chia sẻ</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.iconCircleBtn}
                  activeOpacity={0.82}
                  onPress={() => setShowShareModal(true)}>
                  <Share2 size={16} color="#2C1E16" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.iconCircleBtn}
                  activeOpacity={0.82}
                  onPress={() => toggleFavorite(product.id)}>
                  <Heart
                    size={16}
                    color={fav ? '#E11D48' : '#2C1E16'}
                    fill={fav ? '#E11D48' : 'transparent'}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.iconCircleBtn}
                  activeOpacity={0.82}
                  onPress={() => router.push('/cart')}>
                  <ShoppingBag size={16} color="#2C1E16" />
                  {cartCount > 0 && (
                    <View style={styles.cartBadge}>
                      <Text style={styles.cartBadgeText}>
                        {cartCount > 99 ? '99+' : cartCount}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isMobile && styles.scrollContentMobile,
        ]}
        showsVerticalScrollIndicator={false}>

        {/* 2. Clean 2-Column Boutique Card */}
        <View
          style={[
            styles.mainCard,
            isDesktop ? styles.mainCardDesktop : styles.mainCardMobile,
          ]}>
          {/* Left: Clean Neutral Square Photo + Minimal Thumbnails */}
          <View
            style={[
              styles.galleryCol,
              isDesktop && styles.galleryColDesktop,
            ]}>
            <View
              style={[
                styles.mainImageFrame,
                showLiveComboStudio && styles.mainImageFrameCombo,
              ]}
              onTouchStart={(e: any) => {
                const t = e?.nativeEvent?.touches?.[0] || e?.touches?.[0];
                if (t) {
                  mainSwipeRef.current = {
                    startX: t.pageX ?? t.clientX ?? 0,
                    startY: t.pageY ?? t.clientY ?? 0,
                  };
                }
              }}
              onTouchEnd={(e: any) => {
                if (galleryItems.length <= 1) return;
                const t =
                  e?.nativeEvent?.changedTouches?.[0] ||
                  e?.changedTouches?.[0];
                if (!t) return;
                const dx =
                  (t.pageX ?? t.clientX ?? 0) - mainSwipeRef.current.startX;
                const dy =
                  (t.pageY ?? t.clientY ?? 0) - mainSwipeRef.current.startY;
                if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                  if (dx < 0) {
                    handleSelectGalleryIndex(
                      (safeGalleryIndex + 1) % galleryItems.length
                    );
                  } else {
                    handleSelectGalleryIndex(
                      (safeGalleryIndex - 1 + galleryItems.length) %
                        galleryItems.length
                    );
                  }
                }
              }}
              {...(Platform.OS === 'web'
                ? ({
                    onMouseDown: (e: any) => {
                      mainSwipeRef.current = {
                        startX: e.clientX ?? 0,
                        startY: e.clientY ?? 0,
                      };
                    },
                    onMouseUp: (e: any) => {
                      if (galleryItems.length <= 1) return;
                      const dx =
                        (e.clientX ?? 0) - mainSwipeRef.current.startX;
                      const dy =
                        (e.clientY ?? 0) - mainSwipeRef.current.startY;
                      if (
                        Math.abs(dx) > 45 &&
                        Math.abs(dx) > Math.abs(dy) * 1.2
                      ) {
                        if (dx < 0) {
                          handleSelectGalleryIndex(
                            (safeGalleryIndex + 1) % galleryItems.length
                          );
                        } else {
                          handleSelectGalleryIndex(
                            (safeGalleryIndex - 1 + galleryItems.length) %
                              galleryItems.length
                          );
                        }
                      }
                    },
                  } as any)
                : {})}>
              {showLiveComboStudio ? (
                <ComboStudioLiveView
                  slot1={selectedSlot1}
                  slot2={selectedSlot2}
                  themeBadge={curatedComboDef?.themeBadge}
                  onRandomize={
                    slot1Candidates.length > 1 || slot2Candidates.length > 1
                      ? handleRandomizeComboPair
                      : undefined
                  }
                />
              ) : activeDisplayImage ? (
                Platform.OS === 'web' && resolveImgUri(activeDisplayImage) ? (
                  React.createElement('img', {
                    src: resolveImgUri(activeDisplayImage)!,
                    alt: product.name,
                    decoding: 'async',
                    draggable: false,
                    style: {
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                      userSelect: 'none',
                    },
                  })
                ) : (
                  <Image
                    source={
                      typeof activeDisplayImage === 'string'
                        ? { uri: activeDisplayImage }
                        : (activeDisplayImage as any)
                    }
                    style={[
                      styles.mainImage,
                      isCloseupZoom && { transform: [{ scale: 1.22 }] },
                    ]}
                    resizeMode="cover"
                  />
                )
              ) : (
                <View style={styles.imagePlaceholder}>
                  <Text style={{ fontSize: 56 }}>
                    {getCategoryEmoji(product.category)}
                  </Text>
                </View>
              )}

              {galleryItems.length > 1 && !showLiveComboStudio && !isMobile && (
                <>
                  <TouchableOpacity
                    style={[styles.arrowBtn, styles.arrowLeft]}
                    onPress={() =>
                      handleSelectGalleryIndex(
                        (safeGalleryIndex - 1 + galleryItems.length) %
                          galleryItems.length
                      )
                    }
                    activeOpacity={0.8}>
                    <ChevronLeft size={18} color="#4A3728" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.arrowBtn, styles.arrowRight]}
                    onPress={() =>
                      handleSelectGalleryIndex(
                        (safeGalleryIndex + 1) % galleryItems.length
                      )
                    }
                    activeOpacity={0.8}>
                    <ChevronRight size={18} color="#4A3728" />
                  </TouchableOpacity>
                </>
              )}

              {activeAccessory && (activeAccessory.priceDelta ?? 0) > 0 && (
                <View style={styles.attachedAccessoryPill}>
                  <Text style={styles.attachedAccessoryText} numberOfLines={1}>
                    {activeAccessory.emoji ? `${activeAccessory.emoji} ` : ''}
                    Kèm: {activeAccessory.name} (+{formatVND(activeAccessory.priceDelta || 0)})
                  </Text>
                </View>
              )}

              {!showLiveComboStudio && (
                <View style={styles.counterPill}>
                  <Text style={styles.counterPillText}>
                    {safeGalleryIndex + 1} / {galleryItems.length}
                  </Text>
                </View>
              )}
            </View>

            {/* Clean Square Thumbnails (Swipeable / Mouse-Draggable) - hidden for Curated Combos so no single-item clutter appears */}
            {galleryItems.length > 1 && !curatedComboDef && (
              <ScrollView
                ref={thumbScrollRef}
                horizontal
                showsHorizontalScrollIndicator={true}
                scrollEventThrottle={16}
                contentContainerStyle={styles.thumbRow}
                {...(Platform.OS === 'web'
                  ? ({
                      onMouseDown: (e: any) => {
                        const node = e?.currentTarget;
                        if (!node) return;
                        thumbDragRef.current = {
                          isDown: true,
                          startX: e.pageX - (node.offsetLeft || 0),
                          scrollLeft: node.scrollLeft || 0,
                          moved: false,
                        };
                      },
                      onMouseLeave: () => {
                        thumbDragRef.current.isDown = false;
                      },
                      onMouseUp: () => {
                        thumbDragRef.current.isDown = false;
                      },
                      onMouseMove: (e: any) => {
                        if (!thumbDragRef.current.isDown) return;
                        const node = e?.currentTarget;
                        if (!node) return;
                        e.preventDefault?.();
                        const x = e.pageX - (node.offsetLeft || 0);
                        const walk = x - thumbDragRef.current.startX;
                        if (Math.abs(walk) > 5) {
                          thumbDragRef.current.moved = true;
                        }
                        node.scrollLeft = thumbDragRef.current.scrollLeft - walk;
                      },
                    } as any)
                  : {})}>
                {galleryItems.map((gItem, idx) => {
                  const isSelected = safeGalleryIndex === idx;
                  const thumbImg = gItem.image || product.image;
                  return (
                    <TouchableOpacity
                      key={gItem.id}
                      style={[
                        styles.thumbBox,
                        isSelected && styles.thumbBoxActive,
                      ]}
                      onPress={() => {
                        if (thumbDragRef.current.moved) {
                          thumbDragRef.current.moved = false;
                          return;
                        }
                        handleSelectGalleryIndex(idx);
                      }}
                      activeOpacity={0.85}>
                      {thumbImg ? (
                        Platform.OS === 'web' && resolveImgUri(thumbImg) ? (
                          React.createElement('img', {
                            src: resolveImgUri(thumbImg)!,
                            alt: gItem.label || product.name,
                            decoding: 'async',
                            draggable: false,
                            style: {
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                              display: 'block',
                              userSelect: 'none',
                              pointerEvents: 'none',
                            },
                          })
                        ) : (
                          <Image
                            source={
                              typeof thumbImg === 'string'
                                ? { uri: thumbImg }
                                : (thumbImg as any)
                            }
                            style={styles.thumbImg}
                            resizeMode="cover"
                          />
                        )
                      ) : (
                        <Text style={{ fontSize: 20 }}>
                          {getCategoryEmoji(product.category)}
                        </Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {/* Right: Calm, Uncluttered Product Details & Pill Selectors */}
          <View
            style={[
              styles.infoCol,
              isDesktop && styles.infoColDesktop,
            ]}>
            {/* Clean Single-Line Editorial Metadata Row */}
            <View style={styles.quietMetaRow}>
              <Text style={styles.quietMetaCat}>
                {getCategoryLabel(product.category)}
              </Text>
              <Text style={styles.quietMetaDot}>•</Text>
              {productReviewStats.hasReviews &&
              productReviewStats.averageRating !== null ? (
                <View style={styles.quietMetaInline}>
                  <Star
                    size={13}
                    color="#F59E0B"
                    fill="#F59E0B"
                  />
                  <Text style={styles.quietMetaRating}>
                    {productReviewStats.averageRating.toFixed(1)} ({productReviewStats.reviewCount})
                  </Text>
                </View>
              ) : (
                <Text style={styles.quietMetaText}>☆ Chưa có đánh giá</Text>
              )}
              <Text style={styles.quietMetaDot}>•</Text>
              <Text
                style={[
                  styles.quietMetaText,
                  productSoldCount > 0 && { fontWeight: '700', color: '#5C4033' },
                ]}>
                Đã bán {formatSoldCount(productSoldCount)}
              </Text>
              <Text style={styles.quietMetaDot}>•</Text>
              <View style={styles.quietMetaInline}>
                <Clock size={13} color="#7A6A5E" />
                <Text style={styles.quietMetaText}>
                  {product.isMadeToOrder !== false
                    ? 'Đặt làm 5–6 ngày'
                    : product.quantity > 0
                    ? `Có sẵn ${product.quantity} sp`
                    : 'Tạm hết hàng'}
                </Text>
              </View>
            </View>

            {/* Editorial Serif Title */}
            <Text style={[styles.title, isMobile && styles.titleMobile]}>
              {product.name}
            </Text>

            {/* Calm Price Row */}
            <View style={styles.priceRow}>
              <Text style={styles.priceText}>{formatVND(effectivePrice)}</Text>
              {isComboActive && comboSavings > 0 && (
                <View style={styles.savingsPill}>
                  <Text style={styles.savingsPillText}>
                    Tiết kiệm {formatVND(comboSavings)}
                  </Text>
                </View>
              )}
              {accessoryDelta > 0 && (
                <Text style={styles.priceDeltaNote}>
                  (Đã gồm +{formatVND(accessoryDelta)})
                </Text>
              )}
            </View>

            {/* Short hook description stays right below price for Curated Combos; single products put Color Selector first! */}
            {curatedComboDef ? (
              <Text style={styles.descriptionText}>{product.description}</Text>
            ) : null}

            <View style={styles.divider} />

            {/* 1. Compact Color / Combo Package Selector */}
            {colorOptions.length > 0 && (() => {
              const regularColorOptions = colorOptions.filter(
                (c) => !isComboColorOption(c)
              );
              const inlineComboOptions = colorOptions.filter((c) =>
                isComboColorOption(c)
              );

              return (
                <View style={styles.selectorGroup}>
                  <Text style={styles.selectorLabel}>
                    {curatedComboDef ? 'Chọn gói Combo' : 'Màu sắc: '}
                    {!curatedComboDef && (
                      <Text style={styles.selectorValue}>
                        {isComboActive
                          ? stripDecorativeEmojis(activeColor?.name) ||
                            'Combo 2 Mẫu Tự Chọn'
                          : formatColorOptionName(
                              activeColor?.name ?? product.color
                            )}
                      </Text>
                    )}
                  </Text>

                  {curatedComboDef ? (
                    <View style={styles.comboPkgList}>
                      {colorOptions.map((c) => {
                        const isSelected = activeColor?.id === c.id;
                        const displayLabel =
                          stripDecorativeEmojis(c.name) || c.name;
                        const displayPillPrice =
                          isSelected && comboPricing.isDynamicUpgrade
                            ? baseVariantPrice
                            : c.price && Number(c.price) > 0
                              ? Number(c.price)
                              : 0;
                        return (
                          <TouchableOpacity
                            key={c.id}
                            style={[
                              styles.comboPkgBtn,
                              isSelected && styles.comboPkgBtnSelected,
                            ]}
                            onPress={() => handleSelectColor(c)}
                            activeOpacity={0.82}>
                            <View style={styles.comboPkgLeft}>
                              <View
                                style={[
                                  styles.comboPkgCheck,
                                  isSelected && styles.comboPkgCheckSelected,
                                ]}>
                                {isSelected ? (
                                  <Check
                                    size={11}
                                    color="#FFFDF9"
                                    strokeWidth={3}
                                  />
                                ) : null}
                              </View>
                              <Text
                                style={[
                                  styles.comboPkgName,
                                  isSelected && styles.comboPkgNameSelected,
                                ]}>
                                {displayLabel}
                              </Text>
                            </View>
                            {displayPillPrice > 0 ? (
                              <Text
                                style={[
                                  styles.comboPkgPrice,
                                  isSelected && styles.comboPkgPriceSelected,
                                  Platform.OS === 'web'
                                    ? ({ whiteSpace: 'nowrap' } as any)
                                    : null,
                                ]}
                                numberOfLines={1}>
                                {formatVND(displayPillPrice)}
                              </Text>
                            ) : null}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ) : (
                    <View style={styles.singleVariantStack}>
                      {/* Compact flex-wrap color pills (2-3 per row, no repeated unit price) */}
                      {regularColorOptions.length > 0 && (
                        <View style={styles.pillWrap}>
                          {regularColorOptions.map((c) => {
                            const isSelected = activeColor?.id === c.id;
                            const cleanName = formatColorOptionName(c.name);
                            return (
                              <TouchableOpacity
                                key={c.id}
                                style={[
                                  styles.optionPill,
                                  isSelected && styles.optionPillSelected,
                                ]}
                                onPress={() => handleSelectColor(c)}
                                activeOpacity={0.8}>
                                <View
                                  style={[
                                    styles.colorDot,
                                    { backgroundColor: c.hex },
                                  ]}
                                />
                                <Text
                                  style={[
                                    styles.optionPillText,
                                    isSelected && styles.optionPillTextSelected,
                                  ]}>
                                  {cleanName}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}

                      {/* Dedicated highlighted full-width Combo row right below single colors */}
                      {inlineComboOptions.map((c) => {
                        const isSelected = activeColor?.id === c.id;
                        const displayLabel =
                          stripDecorativeEmojis(c.name) || c.name;
                        const comboRowPrice =
                          isSelected && comboPricing.isDynamicUpgrade
                            ? baseVariantPrice
                            : c.price && Number(c.price) > 0
                              ? Number(c.price)
                              : 0;
                        const comboRowSavings = isSelected
                          ? comboSavings
                          : Math.max(0, singleRefPrice * 2 - comboRowPrice);

                        return (
                          <TouchableOpacity
                            key={c.id}
                            style={[
                              styles.inlineComboCard,
                              isSelected && styles.inlineComboCardSelected,
                            ]}
                            onPress={() => handleSelectColor(c)}
                            activeOpacity={0.82}>
                            <View style={styles.inlineComboLeft}>
                              <View
                                style={[
                                  styles.comboPkgCheck,
                                  isSelected && styles.comboPkgCheckSelected,
                                ]}>
                                {isSelected ? (
                                  <Check
                                    size={11}
                                    color="#FFFFFF"
                                    strokeWidth={3}
                                  />
                                ) : null}
                              </View>
                              <View style={styles.inlineComboTitleCol}>
                                <Text
                                  style={[
                                    styles.inlineComboTitle,
                                    isSelected && styles.inlineComboTitleSelected,
                                  ]}
                                  numberOfLines={1}>
                                  {displayLabel}
                                </Text>
                                {comboRowSavings > 0 && (
                                  <View style={styles.inlineComboSaveBadge}>
                                    <Text style={styles.inlineComboSaveText}>
                                      Tiết kiệm {formatCompactSavings(comboRowSavings)}
                                    </Text>
                                  </View>
                                )}
                              </View>
                            </View>
                            {comboRowPrice > 0 && (
                              <Text
                                style={[
                                  styles.inlineComboPrice,
                                  isSelected && styles.inlineComboPriceSelected,
                                  Platform.OS === 'web'
                                    ? ({ whiteSpace: 'nowrap' } as any)
                                    : null,
                                ]}
                                numberOfLines={1}>
                                {formatVND(comboRowPrice)}
                              </Text>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}

                  {isComboActive && (
                    <View style={{ marginTop: 8 }}>
                      <ComboSlotSelector
                        slot1Candidates={slot1Candidates}
                        slot2Candidates={slot2Candidates}
                        selectedSlot1={selectedSlot1}
                        selectedSlot2={selectedSlot2}
                        onSelectSlot1={(cand: ComboSlotCandidate) => {
                          setSlot1Id(cand.id);
                          const l1 =
                            stripDecorativeEmojis(cand.label) || cand.label;
                          const s2Label =
                            stripDecorativeEmojis(selectedSlot2?.label) || '';
                          setComboNote(s2Label ? `${l1} + ${s2Label}` : l1);
                        }}
                        onSelectSlot2={(cand: ComboSlotCandidate) => {
                          setSlot2Id(cand.id);
                          const l2 =
                            stripDecorativeEmojis(cand.label) || cand.label;
                          const s1Label =
                            stripDecorativeEmojis(selectedSlot1?.label) || '';
                          setComboNote(s1Label ? `${s1Label} + ${l2}` : l2);
                        }}
                        customNote={comboNote}
                        onChangeCustomNote={setComboNote}
                      />
                    </View>
                  )}
                </View>
              );
            })()}

            {/* 2. Packaging / Gift Box Variant Cards (Clean Lucide Icons) */}
            <View style={styles.selectorGroup}>
              <Text style={styles.selectorHeading}>Tùy chọn đóng gói</Text>

              <View style={styles.comboPkgList}>
                {accessoryOptions.map((acc) => {
                  const isSelected = activeAccessory?.id === acc.id;
                  const delta = acc.priceDelta ?? 0;
                  const isGiftOption = acc.id === 'gift_box_letter';
                  return (
                    <TouchableOpacity
                      key={acc.id}
                      style={[
                        styles.packagingCard,
                        isSelected && styles.packagingCardSelected,
                      ]}
                      onPress={() => handleSelectAccessory(acc)}
                      activeOpacity={0.82}>
                      <View
                        style={[
                          styles.comboPkgCheck,
                          { marginTop: 2 },
                          isSelected && styles.comboPkgCheckSelected,
                        ]}>
                        {isSelected ? (
                          <Check size={11} color="#FFFFFF" strokeWidth={3} />
                        ) : null}
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                        <View style={styles.packagingTopRow}>
                          <View style={styles.packagingTitleRow}>
                            {isGiftOption ? (
                              <Gift size={15} color="#5C3A28" />
                            ) : (
                              <Package size={15} color="#5C3A28" />
                            )}
                            <Text style={styles.packagingTitle} numberOfLines={2}>
                              {acc.name}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.packagingPricePill,
                              delta > 0 && styles.packagingPricePillPaid,
                            ]}>
                            <Text
                              style={[
                                styles.packagingPriceText,
                                delta > 0 && styles.packagingPriceTextPaid,
                                Platform.OS === 'web'
                                  ? ({ whiteSpace: 'nowrap' } as any)
                                  : null,
                              ]}
                              numberOfLines={1}>
                              {delta > 0 ? `+${formatVND(delta)}` : 'Miễn phí'}
                            </Text>
                          </View>
                        </View>
                        {isGiftOption ? (
                          <View style={styles.giftChecklist}>
                            <View style={styles.giftCheckRow}>
                              <Check size={13} color="#5C3A28" style={{ marginTop: 2 }} />
                              <Text style={styles.giftCheckText}>
                                Hộp carton vintage thắt nơ ruy băng
                              </Text>
                            </View>
                            <View style={styles.giftCheckRow}>
                              <Check size={13} color="#5C3A28" style={{ marginTop: 2 }} />
                              <Text style={styles.giftCheckText}>
                                Lót rơm thơm giấy cao cấp
                              </Text>
                            </View>
                            <View style={styles.giftCheckRow}>
                              <Check size={13} color="#5C3A28" style={{ marginTop: 2 }} />
                              <Text style={styles.giftCheckText}>
                                Thiệp viết tay theo yêu cầu
                              </Text>
                            </View>
                            <View style={styles.giftCheckRow}>
                              <Check size={13} color="#5C3A28" style={{ marginTop: 2 }} />
                              <Text style={styles.giftCheckTextAccent}>
                                Tặng kèm 1 món quà len mini bí mật
                              </Text>
                            </View>
                          </View>
                        ) : (
                          <Text style={styles.packagingDesc}>
                            {acc.description ||
                              'Bọc chống sốc cẩn thận, tối ưu chi phí cho bạn mua về tự dùng hoặc decor.'}
                          </Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Live Vintage Air-Mail Postcard Preview when Set Quà Tặng Đặc Biệt (+25.000₫) is active */}
              {activeAccessory?.id === 'gift_box_letter' && (
                <VintageGiftCardPreview
                  value={giftCardNote}
                  onChange={setGiftCardNote}
                />
              )}
            </View>

            {/* Desktop Inline Purchase Row */}
            {!isAdmin && isDesktop && (
              <View style={styles.purchaseRow}>
                <View style={styles.qtyBox}>
                  <TouchableOpacity
                    style={styles.qtyBtn}
                    onPress={() => setQuantity(Math.max(1, quantity - 1))}>
                    <Minus size={16} color="#2C1E16" />
                  </TouchableOpacity>
                  <Text style={styles.qtyValue}>{quantity}</Text>
                  <TouchableOpacity
                    style={styles.qtyBtn}
                    onPress={() =>
                      setQuantity(Math.min(quantity + 1, maxOrderQty))
                    }>
                    <Plus size={16} color="#2C1E16" />
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={styles.cartBtn}
                  onPress={handleAddToCart}
                  activeOpacity={0.85}>
                  <ShoppingCart size={16} color="#5C3A28" />
                  <Text style={styles.cartBtnText}>
                    {editCartItemId ? 'Cập nhật giỏ hàng' : PD_ADD_TO_CART}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.buyBtn}
                  onPress={handleBuyNow}
                  activeOpacity={0.85}>
                  <Text style={styles.buyBtnText}>{PD_BUY_NOW}</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Product Description for Single Products (placed below Packaging so Color selection comes immediately after Price) */}
            {!curatedComboDef && Boolean(product.description?.trim()) && (
              <View style={styles.singleDescriptionBlock}>
                <Text style={styles.selectorHeading}>Mô tả sản phẩm</Text>
                <Text style={styles.descriptionText}>{product.description}</Text>
              </View>
            )}

            {/* 7. Clean Trust Strip Card (Material, 1-to-1 Guarantee & Consult Link) */}
            <View style={styles.trustCard}>
              <View style={styles.trustRow}>
                <View style={styles.trustIconBeige}>
                  <Sparkles size={14} color="#5C3A28" />
                </View>
                <Text style={styles.trustText}>
                  <Text style={styles.trustTextBold}>Chất liệu: </Text>
                  {product.material}, mềm mịn và bền màu.
                </Text>
              </View>

              <View style={styles.trustDivider} />

              <View style={styles.trustRow}>
                <View style={styles.trustIconSage}>
                  <ShieldCheck size={14} color="#3D6B52" />
                </View>
                <Text style={styles.trustTextSage}>
                  Cam kết đổi trả 1-đổi-1 nếu lỗi hoặc hỏng form khi vận chuyển.
                </Text>
              </View>

              {!isAdmin && (
                <>
                  <View style={styles.trustDivider} />
                  <TouchableOpacity
                    style={styles.trustConsultRow}
                    onPress={() => openChatWithProduct(buildVariantProduct())}
                    activeOpacity={0.75}>
                    <View style={styles.trustConsultLeft}>
                      <View style={styles.trustIconBeige}>
                        <MessageCircle size={14} color="#5C3A28" />
                      </View>
                      <Text style={styles.trustConsultText}>
                        Nhắn tiệm tư vấn hoặc phối màu riêng
                      </Text>
                    </View>
                    <ChevronRight size={16} color="#7A6A5E" />
                  </TouchableOpacity>
                </>
              )}
            </View>

            {isAdmin && (
              <View style={styles.adminRow}>
                <TouchableOpacity
                  style={styles.adminActionBtn}
                  onPress={() => router.push(`/edit-product/${product.id}`)}>
                  <Edit3 size={14} color="#4A3728" />
                  <Text style={styles.adminActionText}>Sửa</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.adminActionBtn}
                  onPress={() => setShowShareModal(true)}>
                  <Share2 size={14} color="#4A3728" />
                  <Text style={styles.adminActionText}>Chia sẻ mẫu</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.adminActionBtn}
                  onPress={() => openChatWithProduct(buildVariantProduct())}>
                  <MessageCircle size={14} color="#4A3728" />
                  <Text style={styles.adminActionText}>Gửi vào chat</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.adminActionBtn, styles.adminDeleteBtn]}
                  onPress={handleDelete}>
                  <Trash2 size={14} color={COLORS.error} />
                  <Text style={[styles.adminActionText, { color: COLORS.error }]}>
                    Xóa
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {/* 8. Compact Customer Reviews Section */}
        <View
          style={[
            styles.sectionCard,
            !isDesktop && styles.sectionCardMobile,
          ]}>
          <View style={styles.reviewsHeader}>
            <Text
              style={[
                styles.reviewsTitle,
                Platform.OS === 'web' ? ({ whiteSpace: 'nowrap' } as any) : null,
              ]}
              numberOfLines={1}>
              {PD_REVIEWS} ({(Array.isArray(product.reviews) ? product.reviews : []).length})
            </Text>
            {canReview && !showReviewForm ? (
              <TouchableOpacity
                style={styles.writeReviewBtn}
                onPress={() => setShowReviewForm(true)}>
                <MessageSquare size={14} color="#5C3A28" />
                <Text style={styles.writeReviewText}>Viết đánh giá</Text>
              </TouchableOpacity>
            ) : !canReview && !showReviewForm ? (
              <View style={styles.reviewNoticePill}>
                <Text
                  style={[
                    styles.reviewNoticeText,
                    Platform.OS === 'web'
                      ? ({ whiteSpace: 'nowrap' } as any)
                      : null,
                  ]}
                  numberOfLines={1}>
                  Mở sau khi giao thành công
                </Text>
              </View>
            ) : null}
          </View>

          {showReviewForm && (
            <View style={styles.reviewForm}>
              <View style={styles.reviewStarsInput}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity
                    key={star}
                    onPress={() => setReviewRating(star)}>
                    <Star
                      size={24}
                      color={COLORS.starYellow}
                      fill={
                        star <= reviewRating ? COLORS.starYellow : 'transparent'
                      }
                    />
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={styles.reviewInput}
                value={reviewText}
                onChangeText={setReviewText}
                placeholder="Chia sẻ cảm nhận của bạn về sản phẩm..."
                placeholderTextColor={COLORS.lightText}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
              <View style={styles.reviewFormActions}>
                <TouchableOpacity
                  style={styles.cancelReviewBtn}
                  onPress={() => {
                    setShowReviewForm(false);
                    setReviewText('');
                  }}>
                  <Text style={styles.cancelReviewText}>Hủy</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.submitReviewBtn}
                  onPress={submitReview}>
                  <Text style={styles.submitReviewText}>Gửi đánh giá</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {productReviewStats.reviews.length === 0 ? (
            <Text style={styles.emptyReviewsText}>
              Chưa có đánh giá nào cho sản phẩm này. Hãy là người đầu tiên chia sẻ cảm nhận sau khi nhận hàng nhé.
            </Text>
          ) : (
            productReviewStats.reviews.map((review) => (
              <View key={review.id} style={styles.reviewItem}>
                <View style={styles.reviewItemHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                    <Text style={styles.reviewUser}>{review.userName}</Text>
                    {review.date ? (
                      <Text style={{ fontSize: 11, color: '#9A8878' }}>
                        •{' '}
                        {review.date.includes('T')
                          ? new Date(review.date).toLocaleDateString('vi-VN')
                          : review.date}
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={styles.reviewStars}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          size={12}
                          color={COLORS.starYellow}
                          fill={
                            star <= review.rating
                              ? COLORS.starYellow
                              : 'transparent'
                          }
                        />
                      ))}
                    </View>
                    {isAdmin && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <TouchableOpacity
                          onPress={() => {
                            if (replyingReviewId === review.id) {
                              setReplyingReviewId(null);
                              setAdminReplyInput('');
                            } else {
                              setReplyingReviewId(review.id);
                              setAdminReplyInput(review.adminReply || '');
                            }
                          }}
                          style={{
                            paddingHorizontal: 7,
                            paddingVertical: 3,
                            borderRadius: 6,
                            backgroundColor: '#F3ECE2',
                          }}>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#5C4033' }}>
                            Phản hồi
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => removeProductReview(product.id, review.id)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                          <Trash2 size={13} color={COLORS.error} />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                </View>
                <Text style={styles.reviewComment}>{review.comment}</Text>
                {review.adminReply ? (
                  <View
                    style={{
                      marginTop: 8,
                      backgroundColor: '#FAF5EE',
                      borderLeftWidth: 3,
                      borderLeftColor: '#8C684C',
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 8,
                    }}>
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#5C4033', marginBottom: 2 }}>
                      🧶 Phản hồi từ Tiệm Cuộn Len:
                    </Text>
                    <Text style={{ fontSize: 12.5, color: '#4A3728', lineHeight: 18 }}>
                      {review.adminReply}
                    </Text>
                  </View>
                ) : null}
                {isAdmin && replyingReviewId === review.id && (
                  <View style={{ marginTop: 8, gap: 6 }}>
                    <TextInput
                      style={[styles.reviewInput, { minHeight: 58 }]}
                      value={adminReplyInput}
                      onChangeText={setAdminReplyInput}
                      placeholder="Nhập phản hồi của Tiệm cho đánh giá này..."
                      placeholderTextColor={COLORS.lightText}
                      multiline
                    />
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                      <TouchableOpacity
                        style={styles.cancelReviewBtn}
                        onPress={() => {
                          setReplyingReviewId(null);
                          setAdminReplyInput('');
                        }}>
                        <Text style={styles.cancelReviewText}>Đóng</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.submitReviewBtn}
                        onPress={() => {
                          replyToProductReview(product.id, review.id, adminReplyInput.trim());
                          setReplyingReviewId(null);
                          setAdminReplyInput('');
                        }}>
                        <Text style={styles.submitReviewText}>Lưu phản hồi</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            ))
          )}
        </View>

        {/* 9. Related Products */}
        {relatedProducts.length > 0 && (
          <View
            style={[
              styles.relatedSection,
              !isDesktop && styles.relatedSectionMobile,
            ]}>
            <View style={styles.relatedHeaderRow}>
              <Text style={styles.relatedSectionTitle}>
                Sản phẩm cùng danh mục
              </Text>
              <TouchableOpacity
                onPress={() => router.replace('/')}
                activeOpacity={0.75}>
                <Text style={styles.relatedViewAllLink}>Xem tất cả</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.relatedGrid, isMobile && styles.relatedGridMobile]}>
              {relatedProducts.map((rel) => (
                <ProductCard
                  key={rel.id}
                  product={rel}
                  variant="grid"
                  numColumns={relatedNumColumns}
                  hideCategoryBadge
                  containerPadding={isMobile ? 16 : undefined}
                  onPress={(p) => router.push(`/product/${p.id}`)}
                />
              ))}
            </View>
          </View>
        )}

        <View style={{ height: isDesktop ? 40 : 120 }} />
      </ScrollView>

      {/* Mobile Sticky Bottom Purchase Bar (lg:hidden, fixed bottom-0 inset-x-0) */}
      {!isAdmin && !isDesktop && (
        <View
          style={[
            styles.mobileBarWrap,
            Platform.OS === 'web'
              ? ({
                  position: 'fixed',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  zIndex: 60,
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                } as any)
              : null,
          ]}>
          <View style={styles.mobileBar}>
            <View style={[styles.qtyBox, styles.mobileQtyBox]}>
              <TouchableOpacity
                style={[styles.qtyBtn, styles.mobileQtyBtn]}
                onPress={() => setQuantity(Math.max(1, quantity - 1))}>
                <Minus size={14} color="#2C1E16" />
              </TouchableOpacity>
              <Text style={[styles.qtyValue, styles.mobileQtyValue]}>
                {quantity}
              </Text>
              <TouchableOpacity
                style={[styles.qtyBtn, styles.mobileQtyBtn]}
                onPress={() =>
                  setQuantity(Math.min(quantity + 1, maxOrderQty))
                }>
                <Plus size={14} color="#2C1E16" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[styles.cartBtn, styles.mobileCartBtn]}
              onPress={handleAddToCart}
              activeOpacity={0.85}>
              <ShoppingCart size={14} color="#5C3A28" />
              <Text
                style={[
                  styles.cartBtnText,
                  styles.mobileActionBtnText,
                  Platform.OS === 'web' ? ({ whiteSpace: 'nowrap' } as any) : null,
                ]}
                numberOfLines={1}>
                {editCartItemId ? 'Cập nhật' : 'Thêm giỏ'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.buyBtn, styles.mobileBuyBtn]}
              onPress={handleBuyNow}
              activeOpacity={0.85}>
              <Text
                style={[
                  styles.buyBtnText,
                  styles.mobileActionBtnText,
                  Platform.OS === 'web' ? ({ whiteSpace: 'nowrap' } as any) : null,
                ]}
                numberOfLines={1}>
                {PD_BUY_NOW}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Multi-Platform Share Modal */}
      {showShareModal ? (
        <ShareModal
          visible={showShareModal}
          onClose={() => setShowShareModal(false)}
          type="product"
          title={
            activeColor || activeAccessory
              ? `${product.name} (${[activeColor?.name, activeAccessory?.name]
                  .filter(Boolean)
                  .join(' + ')})`
              : product.name
          }
          subtitle={`🧶 ${getCategoryLabel(product.category)} • Đặt đan thủ công theo mẫu (5–6 ngày)`}
          priceText={formatVND(effectivePrice)}
          url={`${PUBLIC_SHOP_URL}/product/${product.id}?s=${encodeURIComponent(
            selectedColorId && activeGalleryIndex > 0 ? selectedColorId : 'cover'
          )}`}
          image={activeDisplayImage || product.image}
          shareText={`🧶 ${product.name}${
            activeColor ? ` - Màu: ${activeColor.name}` : ''
          }${
            activeAccessory ? ` - Phụ kiện: ${activeAccessory.name}` : ''
          } (${formatVND(
            effectivePrice
          )})\n✨ Đan móc thủ công tỉ mỉ theo mẫu tại Tiệm Cuộn Len, tặng kèm hộp quà & thiệp viết tay!`}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FAF6F0',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  scrollContentMobile: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  notFoundText: {
    fontSize: 16,
    color: COLORS.mediumText,
  },
  backLink: {
    fontSize: 15,
    fontWeight: '600',
    color: '#4A3728',
  },

  /* 1. Sticky Glassmorphism Top Bar */
  stickyTopHeader: {
    width: '100%',
    backgroundColor: 'rgba(250, 246, 240, 0.9)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(232, 223, 211, 0.7)',
    zIndex: 40,
  },
  topBarInner: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: 11,
  },
  topBarInnerMobile: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8DFD3',
    ...SHADOWS.small,
  },
  backBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#2C1E16',
  },
  breadcrumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  breadcrumbLink: {
    fontSize: 13,
    color: '#7A6A5E',
  },
  breadcrumbSep: {
    fontSize: 13,
    color: '#C4B5A6',
  },
  breadcrumbCat: {
    fontSize: 13,
    fontWeight: '600',
    color: '#5C3A28',
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sharePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8DFD3',
    ...SHADOWS.small,
  },
  sharePillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2C1E16',
  },
  iconCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8DFD3',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    ...SHADOWS.small,
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#5C3A28',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  cartBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  /* 2. Main 2-Column Boutique Card (Frameless on Mobile <1024px, Card on Desktop >=1024px) */
  mainCard: {
    backgroundColor: '#FFFDF9',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#EDE4D7',
    padding: 24,
    marginBottom: 20,
    ...SHADOWS.small,
  },
  mainCardDesktop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 32,
  },
  mainCardMobile: {
    flexDirection: 'column',
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    padding: 0,
    gap: 16,
    marginBottom: 0,
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },

  /* Left Column: Clean Neutral Frame (never changes border color) */
  galleryCol: {
    width: '100%',
  },
  galleryColDesktop: {
    flex: 0.95,
    maxWidth: 440,
  },
  mainImageFrame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 18,
    backgroundColor: '#F7F2EA',
    borderWidth: 1,
    borderColor: '#EAE0D3',
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainImageFrameCombo: {
    aspectRatio: undefined,
    borderRadius: 24,
    backgroundColor: '#F2EAE0',
    borderColor: 'rgba(232, 223, 211, 0.85)',
    alignItems: 'stretch',
    justifyContent: 'flex-start',
  },
  mainImage: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowBtn: {
    position: 'absolute',
    top: '50%',
    marginTop: -18,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 253, 249, 0.88)',
    borderWidth: 1,
    borderColor: '#E6DBD0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowLeft: {
    left: 10,
  },
  arrowRight: {
    right: 10,
  },
  counterPill: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    backgroundColor: 'rgba(255, 253, 249, 0.88)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  counterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#5C4738',
  },
  attachedAccessoryPill: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    maxWidth: '72%',
    backgroundColor: 'rgba(255, 253, 249, 0.92)',
    borderWidth: 1,
    borderColor: '#E6DDD0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  attachedAccessoryText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4A3728',
  },
  thumbRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
  },
  thumbBox: {
    width: 64,
    height: 64,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F7F2EA',
    borderWidth: 1.5,
    borderColor: '#EAE0D3',
  },
  thumbBoxActive: {
    borderColor: '#6E4F37',
    borderWidth: 2,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },

  /* Right Column: Calm Details */
  infoCol: {
    width: '100%',
    gap: 16,
  },
  infoColDesktop: {
    flex: 1.05,
  },
  quietMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  quietMetaInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  quietMetaCat: {
    fontSize: 12,
    color: '#5C3A28',
    fontWeight: '600',
  },
  quietMetaRating: {
    fontSize: 12,
    color: '#2C1E16',
    fontWeight: '600',
  },
  quietMetaText: {
    fontSize: 12,
    color: '#7A6A5E',
    fontWeight: '500',
  },
  quietMetaDot: {
    fontSize: 12,
    color: '#D5C7B7',
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#2C1E16',
    lineHeight: 34,
    fontFamily:
      Platform.OS === 'web'
        ? ('"Playfair Display", Georgia, "Times New Roman", serif' as any)
        : Platform.OS === 'ios'
        ? 'Georgia'
        : 'serif',
  },
  titleMobile: {
    fontSize: 22,
    lineHeight: 29,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  priceText: {
    fontSize: 24,
    fontWeight: '700',
    color: '#5C3A28',
  },
  savingsPill: {
    backgroundColor: '#F3ECE2',
    borderWidth: 1,
    borderColor: '#E8DFD3',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  savingsPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#5C3A28',
  },
  priceDeltaNote: {
    fontSize: 12.5,
    color: '#7A6A5E',
  },
  descriptionText: {
    fontSize: 13.5,
    lineHeight: 21,
    color: '#7A6A5E',
  },
  divider: {
    height: 1,
    backgroundColor: '#E8DFD3',
    marginVertical: 2,
  },

  /* Soft Pill & Combo Package Selectors */
  selectorGroup: {
    gap: 10,
  },
  selectorHeading: {
    fontSize: 14,
    color: '#2C1E16',
    fontWeight: '600',
  },
  selectorLabel: {
    fontSize: 14,
    color: '#2C1E16',
    fontWeight: '600',
  },
  selectorValue: {
    color: '#5C3A28',
    fontWeight: '700',
  },
  comboPkgList: {
    width: '100%',
    gap: 10,
  },
  comboPkgBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8DFD3',
  },
  comboPkgBtnSelected: {
    backgroundColor: '#F7F1E8',
    borderColor: '#5C3A28',
    borderWidth: 1.5,
    ...SHADOWS.small,
  },
  comboPkgLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  comboPkgCheck: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#E8DFD3',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  comboPkgCheckSelected: {
    borderColor: '#5C3A28',
    backgroundColor: '#5C3A28',
  },
  comboPkgName: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: '#2C1E16',
    fontWeight: '500',
  },
  comboPkgNameSelected: {
    color: '#2C1E16',
    fontWeight: '600',
  },
  comboPkgPrice: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#2C1E16',
    flexShrink: 0,
  },
  comboPkgPriceSelected: {
    color: '#5C3A28',
  },

  /* Packaging Radio Cards */
  packagingCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8DFD3',
  },
  packagingCardSelected: {
    backgroundColor: '#F7F1E8',
    borderColor: '#5C3A28',
    borderWidth: 1.5,
    ...SHADOWS.small,
  },
  packagingTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  packagingTitleRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  packagingTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#2C1E16',
    lineHeight: 18,
  },
  packagingPricePill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8DFD3',
    flexShrink: 0,
  },
  packagingPricePillPaid: {
    backgroundColor: '#5C3A28',
    borderColor: '#5C3A28',
  },
  packagingPriceText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#7A6A5E',
  },
  packagingPriceTextPaid: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  packagingDesc: {
    fontSize: 12,
    lineHeight: 18,
    color: '#7A6A5E',
  },
  giftChecklist: {
    gap: 6,
    marginTop: 2,
  },
  giftCheckRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  giftCheckText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: '#7A6A5E',
  },
  giftCheckTextAccent: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: '#5C3A28',
    fontWeight: '600',
  },

  /* Trust Strip Card (Material, Guarantee, Consult) */
  trustCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.82)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8DFD3',
    overflow: 'hidden',
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  trustDivider: {
    height: 1,
    backgroundColor: 'rgba(232, 223, 211, 0.7)',
  },
  trustIconBeige: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F3ECE2',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  trustIconSage: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EAF2ED',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  trustText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: '#2C1E16',
    paddingTop: 4,
  },
  trustTextBold: {
    fontWeight: '600',
    color: '#2C1E16',
  },
  trustTextSage: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
    color: '#3D6B52',
    paddingTop: 4,
  },
  trustConsultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  trustConsultLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  trustConsultText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#5C3A28',
  },
  singleVariantStack: {
    width: '100%',
    gap: 10,
  },
  pillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 8.5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8DFD3',
    maxWidth: '100%',
  },
  optionPillSelected: {
    backgroundColor: '#F7F1E8',
    borderColor: '#5C3A28',
    borderWidth: 1.5,
    ...SHADOWS.small,
  },
  inlineComboCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#FFFDF9',
    borderWidth: 1,
    borderColor: '#DFCEBC',
  },
  inlineComboCardSelected: {
    backgroundColor: '#F7F1E8',
    borderColor: '#5C3A28',
    borderWidth: 1.5,
    ...SHADOWS.small,
  },
  inlineComboLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inlineComboTitleCol: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  inlineComboTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2C1E16',
  },
  inlineComboTitleSelected: {
    fontWeight: '700',
    color: '#2C1E16',
  },
  inlineComboSaveBadge: {
    backgroundColor: '#F3ECE2',
    borderWidth: 1,
    borderColor: '#E2D4C3',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  inlineComboSaveText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#5C3A28',
  },
  inlineComboPrice: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#5C3A28',
    flexShrink: 0,
  },
  inlineComboPriceSelected: {
    color: '#4A2E1F',
  },
  singleDescriptionBlock: {
    gap: 6,
    paddingTop: 4,
  },
  colorDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(61,43,31,0.18)',
  },
  optionEmoji: {
    fontSize: 15,
  },
  optionPillText: {
    fontSize: 13.5,
    color: '#5C4738',
    fontWeight: '500',
    flexShrink: 1,
  },
  optionPillTextSelected: {
    color: '#3D2B1F',
    fontWeight: '700',
  },
  accessoryList: {
    width: '100%',
    gap: 8,
  },
  accessoryRowBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#FAF6F0',
    borderWidth: 1,
    borderColor: '#E6DDD0',
  },
  accessoryRowBtnSelected: {
    backgroundColor: '#F1E7DA',
    borderColor: '#6E4F37',
  },
  accessoryRowLeft: {
    flex: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accessoryRowLabel: {
    flex: 1,
    flexShrink: 1,
    fontSize: 13.5,
    color: '#5C4738',
    fontWeight: '500',
    lineHeight: 19,
  },
  accessoryRowPrice: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#8C7A6B',
    backgroundColor: '#F2ECE1',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  accessoryRowPriceSelected: {
    color: '#3D2B1F',
    backgroundColor: '#E4D5C3',
    fontWeight: '700',
  },

  /* Purchase Controls */
  purchaseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAF6F0',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E6DDD0',
    paddingHorizontal: 4,
    height: 44,
  },
  qtyBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyValue: {
    minWidth: 26,
    textAlign: 'center',
    fontSize: 14.5,
    fontWeight: '600',
    color: '#3D2B1F',
  },
  cartBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    backgroundColor: '#F3ECE2',
    borderWidth: 1,
    borderColor: '#E8DFD3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
  },
  cartBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#5C3A28',
  },
  buyBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    backgroundColor: '#4A2E1F',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  buyBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },

  /* Subtle Footer Note & Chat Link */
  subtleFooterBox: {
    marginTop: 2,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(214, 200, 184, 0.7)',
    gap: 8,
  },
  subtleMetaLine: {
    fontSize: 13,
    color: '#8C7A6B',
  },
  chatLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  chatLinkText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#6E5239',
  },
  adminRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  adminActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F2ECE1',
  },
  adminDeleteBtn: {
    backgroundColor: '#FDECEC',
  },
  adminActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4A3728',
  },

  /* 8. Compact Reviews Card (Frameless on Mobile <1024px) */
  sectionCard: {
    backgroundColor: '#FFFDF9',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E8DFD3',
    padding: 20,
    marginBottom: 20,
  },
  sectionCardMobile: {
    backgroundColor: 'transparent',
    borderRadius: 0,
    borderWidth: 0,
    borderTopWidth: 1,
    borderTopColor: '#E8DFD3',
    paddingHorizontal: 0,
    paddingVertical: 20,
    marginTop: 22,
    marginBottom: 0,
  },
  reviewsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  reviewsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2C1E16',
  },
  reviewNoticePill: {
    backgroundColor: '#F3ECE2',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E8DFD3',
  },
  reviewNoticeText: {
    fontSize: 11,
    color: '#7A6A5E',
    fontWeight: '500',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#2C1E16',
  },
  writeReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F3ECE2',
  },
  writeReviewText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#5C3A28',
  },
  emptyReviewsText: {
    fontSize: 12.5,
    lineHeight: 19,
    color: '#7A6A5E',
  },
  reviewForm: {
    backgroundColor: '#FAF6F0',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    gap: 10,
  },
  reviewStarsInput: {
    flexDirection: 'row',
    gap: 6,
  },
  reviewInput: {
    backgroundColor: '#FFFDF9',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E6DDD0',
    padding: 10,
    fontSize: 14,
    color: '#3D2B1F',
    minHeight: 72,
  },
  reviewFormActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  cancelReviewBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#EDE4D7',
  },
  cancelReviewText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#5C4738',
  },
  submitReviewBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#5C4033',
  },
  submitReviewText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFDF9',
  },
  reviewItem: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F0E8DD',
    gap: 4,
  },
  reviewItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewUser: {
    fontSize: 14,
    fontWeight: '600',
    color: '#3D2B1F',
  },
  reviewStars: {
    flexDirection: 'row',
    gap: 2,
  },
  reviewComment: {
    fontSize: 14,
    color: '#5F5044',
    lineHeight: 20,
  },

  /* 9. Related Section */
  relatedSection: {
    gap: 12,
  },
  relatedSectionMobile: {
    borderTopWidth: 1,
    borderTopColor: '#E8DFD3',
    paddingTop: 20,
    marginTop: 4,
  },
  relatedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  relatedSectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#2C1E16',
    fontFamily:
      Platform.OS === 'web'
        ? ('"Playfair Display", Georgia, "Times New Roman", serif' as any)
        : Platform.OS === 'ios'
        ? 'Georgia'
        : 'serif',
  },
  relatedViewAllLink: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#5C3A28',
  },
  relatedGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  relatedGridMobile: {
    gap: 10,
  },

  /* 10. Mobile Sticky Bottom Bar (fixed bottom-0 inset-x-0) */
  mobileBarWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderTopWidth: 1,
    borderTopColor: '#E8DFD3',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  mobileBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mobileQtyBox: {
    paddingHorizontal: 4,
    height: 44,
    backgroundColor: 'rgba(250, 246, 240, 0.8)',
    borderColor: '#E8DFD3',
    flexShrink: 0,
  },
  mobileQtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  mobileQtyValue: {
    minWidth: 22,
    fontSize: 13,
    fontWeight: '600',
    color: '#2C1E16',
  },
  mobileCartBtn: {
    flex: 1,
    minWidth: 0,
    height: 44,
    paddingHorizontal: 12,
    gap: 6,
    backgroundColor: '#F3ECE2',
    borderColor: '#E8DFD3',
  },
  mobileBuyBtn: {
    flex: 1.15,
    minWidth: 0,
    height: 44,
    paddingHorizontal: 14,
    backgroundColor: '#4A2E1F',
  },
  mobileActionBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
