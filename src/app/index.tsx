import { BoutiqueFooter } from '@/components/BoutiqueFooter';
import { BrandAvatar, BrandTitle } from '@/components/BrandTitle';
import { CategoryChips } from '@/components/CategoryChips';
import { ComboShowcaseSection } from '@/components/ComboShowcaseSection';
import { GrandOpeningPromoSection } from '@/components/GrandOpeningPromoSection';
import { LiveSocialProofToast } from '@/components/LiveSocialProofToast';
import { ProductCard } from '@/components/ProductCard';
import { SectionHeader } from '@/components/SectionHeader';
import { PUBLIC_SHOP_URL, ShareModal } from '@/components/ShareModal';
import { HomeSkeleton } from '@/components/Skeleton';
import {
    HOME_ALL_PRODUCTS,
    HOME_EMPTY_SUBTEXT,
    HOME_EMPTY_TITLE,
    HOME_FEATURED,
    HOME_SEARCH_PLACEHOLDER,
    HOME_WELCOME,
} from '@/constants/strings';
import {
    COLORS,
    SPACING
} from '@/constants/theme';
import { useDebounce } from '@/hooks/useDebounce';
import { useAuth } from '@/store/AuthContext';
import { useOrders } from '@/store/OrderContext';
import { useProducts } from '@/store/ProductContext';
import { useShop } from '@/store/ShopContext';
import { Category, Product } from '@/types/product';
import { getCategoryCraftLine, getCategoryLabel } from '@/utils/getCategoryEmoji';
import {
    getRealProductReviewStats,
    getRealProductSoldCount,
} from '@/utils/productMetrics';
import { useFocusEffect, useRouter } from 'expo-router';
import {
    ArrowRight,
    ChevronLeft,
    ChevronRight,
    CreditCard,
    Gift,
    Heart,
    HeartHandshake,
    Package,
    Pin,
    PlusCircle,
    Search,
    Share2,
    ShoppingBag,
    ShoppingCart,
    SlidersHorizontal,
    Sparkles,
    Truck,
    User as UserIcon,
    X,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    FlatList,
    Image,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
    type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const GAP = 16;
const MAX_CONTAINER_WIDTH = 1152;
const EDITORIAL_SERIF_FONT = Platform.select({
  web: "'Playfair Display', 'Lora', Georgia, 'Times New Roman', serif",
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
});

type SortOption = 'popular' | 'price_asc' | 'price_desc' | 'rating';
type MainLine = 'all' | 'len' | 'kem_nhung';

const KEM_NHUNG_CAT_SET = new Set<string>([
  'VelvetWire',
  'VelvetPots',
  'VelvetFlowers',
  'VelvetAccessories',
  'VelvetStems',
]);

function isVelvetWireProduct(p: Product): boolean {
  if (p.craftLine === 'kem_nhung') return true;
  if (p.craftLine === 'len') return false;
  const name = (p.name || '').toLowerCase();
  const mat = (p.material || '').toLowerCase();
  // Explicit yarn/crochet keywords in product name or material always classify as Len
  if (
    (name.includes('len') || mat.includes('len')) &&
    !name.includes('kẽm nhung') &&
    !name.includes('kẻm nhung') &&
    !mat.includes('kẽm nhung') &&
    !mat.includes('kẻm nhung')
  ) {
    return false;
  }
  if (
    name.includes('kẽm nhung') ||
    name.includes('kẻm nhung') ||
    mat.includes('kẽm nhung') ||
    mat.includes('kẻm nhung')
  ) {
    return true;
  }
  const catLine = getCategoryCraftLine(p.category);
  if (catLine === 'kem_nhung') return true;
  if (catLine === 'len') return false;
  return KEM_NHUNG_CAT_SET.has(p.category);
}

const SORT_OPTIONS: { key: SortOption; label: string }[] = [
  { key: 'popular', label: 'Phổ biến' },
  { key: 'price_asc', label: 'Giá thấp → cao' },
  { key: 'price_desc', label: 'Giá cao → thấp' },
  { key: 'rating', label: 'Đánh giá cao' },
];

export default function HomeScreen() {
  const router = useRouter();
  const {
    products,
    isLoading,
    refetchCartFavorites,
    hasMore,
    loadMore,
    cartCount,
    favorites,
  } = useShop();
  const {
    shopCategories,
    pinnedProductIds,
    pinSyncState,
    togglePinProduct,
    movePinnedProduct,
    clearAllPinnedProducts,
  } = useProducts();
  const { user, role, isAuthenticated } = useAuth();
  const { orders } = useOrders();
  const isAdmin = role === 'admin';
  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'Đang xử lý').length,
    [orders]
  );
  const { width: rawWindowWidth } = useWindowDimensions();
  const windowWidth =
    rawWindowWidth > 0
      ? rawWindowWidth
      : typeof window !== 'undefined' && window.innerWidth > 0
      ? window.innerWidth
      : 1024;

  const isDesktop = windowWidth >= 768;
  const isMobile = windowWidth < 640;
  const numColumns = windowWidth >= 960 ? 4 : windowWidth >= 640 ? 3 : 2;

  const hasFocusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnce.current) {
        hasFocusedOnce.current = true;
        return;
      }
      refetchCartFavorites();
    }, [refetchCartFavorites])
  );

  const [selectedMainLine, setSelectedMainLine] = useState<MainLine>('all');
  const [selectedCategory, setSelectedCategory] = useState<Category>('All');
  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [searchInput, setSearchInput] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const search = useDebounce(searchInput, 300);
  const [refreshing, setRefreshing] = useState(false);
  const [showShareWebModal, setShowShareWebModal] = useState(false);
  // Seamless header: reveals a whisper-thin hairline only once the page is scrolled
  const [isScrolled, setIsScrolled] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(() => (isDesktop ? 74 : 118));

  // Ensure Vietnamese-ready Editorial Serif Google Fonts load immediately in both Expo Web dev & static export
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const linkId = 'tcl-editorial-serif-fonts';
    if (document.getElementById(linkId)) return;
    const link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,500;0,600;0,700;1,500&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500&display=swap';
    document.head.appendChild(link);
  }, []);

  const handleHomeScroll = useCallback((e: any) => {
    const y =
      typeof e?.nativeEvent?.contentOffset?.y === 'number'
        ? e.nativeEvent.contentOffset.y
        : 0;
    const next = y > 10;
    if (next !== isScrolled) setIsScrolled(next);
  }, [isScrolled]);

  // Deduplicate products by normalized name so identical DB entries don't repeat
  const uniqueProducts = useMemo(() => {
    const seen = new Set<string>();
    return products.filter((p) => {
      const key = p.name.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [products]);

  const lenCount = useMemo(
    () => uniqueProducts.filter((p) => !isVelvetWireProduct(p)).length,
    [uniqueProducts]
  );
  const kemNhungCount = useMemo(
    () => uniqueProducts.filter((p) => isVelvetWireProduct(p)).length,
    [uniqueProducts]
  );

  const pinnedRankMap = useMemo(() => {
    const map = new Map<string, number>();
    pinnedProductIds.forEach((id, idx) => {
      map.set(id, idx + 1);
    });
    return map;
  }, [pinnedProductIds]);

  const pinnedProductsList = useMemo(() => {
    const byId = new Map<string, Product>();
    for (const p of uniqueProducts) {
      byId.set(p.id, p);
    }
    const ordered: Product[] = [];
    for (const pid of pinnedProductIds) {
      const match = byId.get(pid);
      if (match) ordered.push(match);
    }
    return ordered;
  }, [uniqueProducts, pinnedProductIds]);

  const filteredProducts = useMemo(() => {
    let list = [...uniqueProducts];
    if (selectedMainLine === 'len') {
      list = list.filter((p) => !isVelvetWireProduct(p));
    } else if (selectedMainLine === 'kem_nhung') {
      list = list.filter((p) => isVelvetWireProduct(p));
    }
    if (selectedCategory !== 'All') {
      if (selectedCategory === 'VelvetWire') {
        list = list.filter((p) => isVelvetWireProduct(p));
      } else {
        list = list.filter(
          (p) => p.category === selectedCategory || p.subCategory === selectedCategory
        );
      }
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.material.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    if (sortBy === 'popular') {
      list.sort((a, b) => {
        const pinA = pinnedRankMap.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const pinB = pinnedRankMap.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        if (pinA !== pinB) return pinA - pinB;
        const soldDiff =
          getRealProductSoldCount(b) - getRealProductSoldCount(a);
        if (soldDiff !== 0) return soldDiff;
        const revA = getRealProductReviewStats(a);
        const revB = getRealProductReviewStats(b);
        if (revB.reviewCount !== revA.reviewCount) {
          return revB.reviewCount - revA.reviewCount;
        }
        return (revB.averageRating || 0) - (revA.averageRating || 0);
      });
    } else if (sortBy === 'price_asc') {
      list.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price_desc') {
      list.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'rating') {
      list.sort((a, b) => {
        const revA = getRealProductReviewStats(a);
        const revB = getRealProductReviewStats(b);
        if (revA.hasReviews !== revB.hasReviews) {
          return revB.hasReviews ? 1 : -1;
        }
        if (revA.hasReviews && revB.hasReviews) {
          const ratingDiff =
            (revB.averageRating || 0) - (revA.averageRating || 0);
          if (ratingDiff !== 0) return ratingDiff;
          if (revB.reviewCount !== revA.reviewCount) {
            return revB.reviewCount - revA.reviewCount;
          }
        }
        return getRealProductSoldCount(b) - getRealProductSoldCount(a);
      });
    }
    return list;
  }, [
    uniqueProducts,
    selectedMainLine,
    selectedCategory,
    search,
    sortBy,
    pinnedRankMap,
  ]);

  const featuredProducts = useMemo(
    () =>
      [...uniqueProducts]
        .sort((a, b) => {
          const soldDiff =
            getRealProductSoldCount(b) - getRealProductSoldCount(a);
          if (soldDiff !== 0) return soldDiff;
          const revA = getRealProductReviewStats(a);
          const revB = getRealProductReviewStats(b);
          if (revA.hasReviews !== revB.hasReviews) {
            return revB.hasReviews ? 1 : -1;
          }
          return (revB.averageRating || 0) - (revA.averageRating || 0);
        })
        .slice(0, 10),
    [uniqueProducts]
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetchCartFavorites();
    setRefreshing(false);
  }, [refetchCartFavorites]);

  const handleEndReached = useCallback(() => {
    if (!hasMore || isLoading) return;
    loadMore();
  }, [hasMore, isLoading, loadMore]);

  const handleCardPress = useCallback(
    (p: Product) => {
      router.push(`/product/${p.id}`);
    },
    [router]
  );

  const handleTogglePin = useCallback(
    (productId: string) => {
      void togglePinProduct(productId);
    },
    [togglePinProduct]
  );

  const renderProductItem = useCallback(
    ({ item }: { item: Product }) => (
      <ProductCard
        product={item}
        variant="grid"
        numColumns={numColumns}
        onPress={handleCardPress}
        pinnedRank={pinnedRankMap.get(item.id) ?? null}
        showPinControl={isAdmin}
        onTogglePin={isAdmin ? handleTogglePin : undefined}
      />
    ),
    [numColumns, handleCardPress, pinnedRankMap, isAdmin, handleTogglePin]
  );

  const showHeroAndFeatured = !search;
  const flatListRef = useRef<FlatList<Product> | null>(null);
  const catalogSectionYRef = useRef<number>(0);

  const scrollToCatalogSection = useCallback(() => {
    setTimeout(() => {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const el = document.getElementById('catalog-filter-anchor');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
      if (catalogSectionYRef.current > 0) {
        flatListRef.current?.scrollToOffset({
          offset: Math.max(0, catalogSectionYRef.current - 12),
          animated: true,
        });
      }
    }, 60);
  }, []);

  const SearchBarBlock = (
    <View
      style={[
        styles.searchContainer,
        isDesktop ? styles.searchContainerDesktop : styles.searchContainerMobile,
        searchFocused && styles.searchContainerFocused,
      ]}>
      <View style={styles.searchIconBadge}>
        <Search
          size={17}
          color={searchFocused ? COLORS.darkText : COLORS.mediumText}
        />
      </View>
      <TextInput
        style={styles.searchInput}
        placeholder={HOME_SEARCH_PLACEHOLDER}
        placeholderTextColor={COLORS.lightText}
        value={searchInput}
        onChangeText={setSearchInput}
        onFocus={() => setSearchFocused(true)}
        onBlur={() => setSearchFocused(false)}
      />
      {searchInput.length > 0 && (
        <TouchableOpacity
          style={styles.clearSearchBtn}
          onPress={() => setSearchInput('')}>
          <X size={15} color={COLORS.mediumText} />
        </TouchableOpacity>
      )}
    </View>
  );

  const containerMaxWidth = Math.min(windowWidth, MAX_CONTAINER_WIDTH);
  const heroPrimaryProduct = featuredProducts[0] ?? uniqueProducts[0] ?? null;
  const heroSecondaryProduct =
    featuredProducts.find(
      (p) => p.id !== heroPrimaryProduct?.id && Boolean(p.image)
    ) ??
    uniqueProducts.find(
      (p) => p.id !== heroPrimaryProduct?.id && Boolean(p.image)
    ) ??
    null;
  const heroSecondaryImage =
    heroSecondaryProduct?.colorOptions?.find((c) => Boolean(c.image))?.image ??
    heroSecondaryProduct?.image ??
    null;

  // Sticky full-width transparent navbar — inner container strictly shares max-w-6xl (1152px) + px-6 (24px)
  // with the page body so Logo (left), Search (center), and Actions (right) align flush with every section below.
  const TopNavBar = (
    <View
      style={[
        styles.stickyHeaderOuter,
        isScrolled && styles.stickyHeaderOuterScrolled,
      ]}
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        if (h > 0 && h !== headerHeight) setHeaderHeight(h);
      }}>
      <View
        style={[
          styles.headerInner,
          isMobile && styles.headerInnerMobile,
        ]}>
        <View style={styles.headerTopRow}>
          <View style={[styles.brandBlock, isMobile && styles.brandBlockMobile]}>
            <Text style={styles.greeting} numberOfLines={1}>
              {HOME_WELCOME}
            </Text>
            <BrandTitle compact={isMobile} />
          </View>

          {isDesktop && SearchBarBlock}

          <View style={styles.headerActions}>
            {/* Share Website Button (both Admin & Customer) */}
            <TouchableOpacity
              style={[styles.iconActionBtn, isMobile && styles.iconActionBtnMobile]}
              onPress={() => setShowShareWebModal(true)}
              activeOpacity={0.75}>
              <Share2 size={isMobile ? 16 : 18} color="#2C1E16" />
            </TouchableOpacity>

            {isAdmin ? (
              <>
                {/* Admin: Add Product Quick Button */}
                <TouchableOpacity
                  style={[styles.loginPillBtn, isMobile && styles.loginPillBtnMobile]}
                  onPress={() => router.push('/add-product')}
                  activeOpacity={0.8}>
                  <PlusCircle size={15} color="#FFFDF9" />
                  <Text style={[styles.loginPillText, isMobile && styles.loginPillTextMobile]}>
                    {isMobile ? 'Thêm' : '+ Thêm SP'}
                  </Text>
                </TouchableOpacity>

                {!isMobile && (
                  <>
                    {/* Admin: Manage Products Inventory Button */}
                    <TouchableOpacity
                      style={styles.iconActionBtn}
                      onPress={() => router.push('/manage-products')}
                      activeOpacity={0.75}>
                      <Package size={18} color="#2C1E16" />
                    </TouchableOpacity>

                    {/* Admin: Orders Button with Pending Badge */}
                    <TouchableOpacity
                      style={styles.iconActionBtn}
                      onPress={() => router.push('/orders')}
                      activeOpacity={0.75}>
                      <ShoppingBag size={18} color="#2C1E16" />
                      {pendingOrdersCount > 0 && (
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>
                            {pendingOrdersCount > 99 ? '99+' : pendingOrdersCount}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </>
                )}
              </>
            ) : (
              <>
                {!isMobile && (
                  <TouchableOpacity
                    style={styles.navTextPillBtn}
                    onPress={() => router.push('/orders')}
                    activeOpacity={0.8}>
                    <Truck size={15} color="#2C1E16" />
                    <Text style={styles.navTextPillLabel}>Theo dõi đơn</Text>
                  </TouchableOpacity>
                )}

                {!isMobile && (
                  /* Client: Quick Favorites Button (on mobile it is in BottomNav) */
                  <TouchableOpacity
                    style={styles.iconActionBtn}
                    onPress={() => router.push('/favorites')}
                    activeOpacity={0.75}>
                    <Heart size={18} color="#2C1E16" />
                    {favorites.length > 0 && (
                      <View style={[styles.badge, styles.favBadge]}>
                        <Text style={styles.badgeText}>
                          {favorites.length > 99 ? '99+' : favorites.length}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                )}

                {/* Client: Quick Cart Button */}
                <TouchableOpacity
                  style={[styles.iconActionBtn, isMobile && styles.iconActionBtnMobile]}
                  onPress={() => router.push('/cart')}
                  activeOpacity={0.75}>
                  <ShoppingCart size={isMobile ? 16 : 18} color="#2C1E16" />
                  {cartCount > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>
                        {cartCount > 99 ? '99+' : cartCount}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              </>
            )}

            {/* Login or Profile Button */}
            {isAuthenticated ? (
              <TouchableOpacity
                style={[styles.userPill, isMobile && styles.userPillMobile]}
                onPress={() => router.push('/profile')}
                activeOpacity={0.8}>
                <BrandAvatar size={isMobile ? 28 : 30} />
                {!isMobile && (
                  <Text style={styles.userPillName} numberOfLines={1}>
                    {isAdmin ? `Quản trị • ${user?.name || 'Admin'}` : user?.name || 'Tài khoản'}
                  </Text>
                )}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.loginPillBtn, isMobile && styles.loginPillBtnMobile]}
                onPress={() => router.push('/login')}
                activeOpacity={0.8}>
                <UserIcon size={14} color="#FFFDF9" />
                <Text style={[styles.loginPillText, isMobile && styles.loginPillTextMobile]}>
                  Đăng nhập
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {!isDesktop && <View style={styles.mobileSearchWrap}>{SearchBarBlock}</View>}
      </View>
    </View>
  );

  const ListHeader = (
    <View style={[styles.constrainedContent, { width: containerMaxWidth, maxWidth: containerMaxWidth }]}>
      {/* Editorial Cozy Boutique Hero & Slim Hairline USP Strip */}
      {showHeroAndFeatured && (
        <View style={[styles.heroSection, isMobile && styles.heroSectionMobile]}>
          <View
            style={[
              styles.heroEditorialRow,
              !isDesktop && styles.heroEditorialStack,
            ]}>
            {/* Geometric decorative large circles framing the Hero collage */}
            <View style={styles.heroOrbFilled} />
            <View style={styles.heroOrbRing} />

            {/* Left Column (60%): Minimal badge, Serif headline, 2-line copy, Coffee-Brown CTA + 2 tags */}
            <View
              style={[
                styles.heroContentCol,
                isDesktop && styles.heroContentColDesktop,
                styles.heroAbove,
              ]}>
              <View style={styles.heroEyebrow}>
                <Sparkles size={12} color="#6B442A" />
                <Text style={styles.heroEyebrowText}>
                  BỘ SƯU TẬP THỦ CÔNG • TIỆM CUỘN LEN
                </Text>
              </View>

              <Text
                style={[
                  styles.heroTitle,
                  isDesktop && styles.heroTitleDesktop,
                  isMobile && styles.heroTitleMobile,
                ]}>
                Đồ len thủ công xinh xắn,{'\n'}chăm chút từng chi tiết
              </Text>

              <Text
                style={[
                  styles.heroSubtitle,
                  isMobile && styles.heroSubtitleMobile,
                ]}
                numberOfLines={2}>
                Móc khoá, hoa kẽm nhung, thú bông & quà tặng đan tay tỉ mỉ từ sợi len mềm mịn cao cấp.
              </Text>

              <View style={styles.heroCtaRow}>
                <Pressable
                  style={({ hovered, pressed }: any) => [
                    styles.heroCtaBtn,
                    isMobile && styles.heroCtaBtnMobile,
                    hovered && styles.heroCtaBtnHover,
                    pressed && { opacity: 0.9 },
                  ]}
                  onPress={scrollToCatalogSection}>
                  <Text style={styles.heroCtaBtnText}>Khám phá tiệm len</Text>
                  <ArrowRight size={15} color="#FFFDF9" strokeWidth={2.2} />
                </Pressable>

                <View style={styles.heroFeatureTag}>
                  <HeartHandshake size={13} color="#6B442A" />
                  <Text style={styles.heroFeatureTagText}>100% Thủ công</Text>
                </View>

                <View style={styles.heroFeatureTag}>
                  <Gift size={13} color="#6B442A" />
                  <Text style={styles.heroFeatureTagText}>Hộp quà & Thư tay</Text>
                </View>
              </View>
            </View>

            {/* Right Column (40%): Magazine Arch Collage — Large Arch Main Photo + Overlapping Secondary Photo + Round Shop Seal */}
            <View
              style={[
                styles.heroCollageCol,
                isDesktop && styles.heroCollageColDesktop,
                !isDesktop && styles.heroCollageColCompact,
                styles.heroAbove,
              ]}>
              <View
                style={[
                  styles.heroCollageCanvas,
                  isMobile && styles.heroCollageCanvasMobile,
                ]}>
                {/* Main Arched Product Photo (rounded-t-full rounded-b-2xl) */}
                {heroPrimaryProduct?.image ? (
                  <TouchableOpacity
                    style={[
                      styles.heroArchFrame,
                      isMobile && styles.heroArchFrameMobile,
                    ]}
                    onPress={() => router.push(`/product/${heroPrimaryProduct.id}`)}
                    activeOpacity={0.9}>
                    <Image
                      source={
                        typeof heroPrimaryProduct.image === 'string'
                          ? { uri: heroPrimaryProduct.image }
                          : (heroPrimaryProduct.image as any)
                      }
                      style={styles.heroArchImg}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                ) : (
                  <View
                    style={[
                      styles.heroArchFrame,
                      isMobile && styles.heroArchFrameMobile,
                      styles.heroArchFallback,
                    ]}>
                    <Image
                      source={require('../../assets/images/logo-shop.png')}
                      style={styles.heroArchImg}
                      resizeMode="cover"
                    />
                  </View>
                )}

                {/* Secondary Overlapping Product Photo (Bottom-Left) */}
                {heroSecondaryProduct && heroSecondaryImage ? (
                  <TouchableOpacity
                    style={[
                      styles.heroSubPhotoCard,
                      isMobile && styles.heroSubPhotoCardMobile,
                    ]}
                    onPress={() => router.push(`/product/${heroSecondaryProduct.id}`)}
                    activeOpacity={0.9}>
                    <Image
                      source={
                        typeof heroSecondaryImage === 'string'
                          ? { uri: heroSecondaryImage }
                          : (heroSecondaryImage as any)
                      }
                      style={styles.heroSubPhotoImg}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                ) : null}

                {/* Round Shop Medallion Seal (Bottom-Right) */}
                <View
                  style={[
                    styles.heroLogoSeal,
                    isMobile && styles.heroLogoSealMobile,
                  ]}>
                  <Image
                    source={require('../../assets/images/logo-shop.png')}
                    style={styles.heroLogoSealImg}
                    resizeMode="cover"
                  />
                </View>
              </View>
            </View>
          </View>

          {/* Ultra-Slim Hairline USP Strip (border-y border-stone-200/70 py-4) — Role-Adaptive */}
          {isAdmin ? (
            <View style={[styles.trustBar, isMobile && styles.trustBarMobile]}>
              <TouchableOpacity
                style={[styles.trustItem, isMobile && styles.trustItemMobile]}
                onPress={() => router.push('/manage-products')}
                activeOpacity={0.75}>
                <View style={styles.trustIconWrap}>
                  <Package size={15} color="#3D2B1F" />
                </View>
                <View style={styles.trustTextWrap}>
                  <Text style={[styles.trustTitle, isMobile && styles.trustTitleMobile]}>
                    {isMobile ? `${uniqueProducts.length} SP` : `Kho hàng (${uniqueProducts.length} SP)`}
                  </Text>
                  {!isMobile && <Text style={styles.trustSub}>Quản lý & sửa giá</Text>}
                </View>
              </TouchableOpacity>
              <View style={styles.trustDivider} />
              <TouchableOpacity
                style={[styles.trustItem, isMobile && styles.trustItemMobile]}
                onPress={() => router.push('/orders')}
                activeOpacity={0.75}>
                <View style={styles.trustIconWrap}>
                  <ShoppingBag size={15} color="#3D2B1F" />
                </View>
                <View style={styles.trustTextWrap}>
                  <Text style={[styles.trustTitle, isMobile && styles.trustTitleMobile]}>
                    {isMobile ? `${orders.length} Đơn` : `Đơn hàng (${pendingOrdersCount} chờ)`}
                  </Text>
                  {!isMobile && <Text style={styles.trustSub}>Duyệt & giao hàng</Text>}
                </View>
              </TouchableOpacity>
              <View style={styles.trustDivider} />
              <TouchableOpacity
                style={[styles.trustItem, isMobile && styles.trustItemMobile]}
                onPress={() => router.push('/payment-methods')}
                activeOpacity={0.75}>
                <View style={styles.trustIconWrap}>
                  <CreditCard size={15} color="#3D2B1F" />
                </View>
                <View style={styles.trustTextWrap}>
                  <Text style={[styles.trustTitle, isMobile && styles.trustTitleMobile]}>
                    {isMobile ? 'Thanh toán' : 'Cấu hình thanh toán'}
                  </Text>
                  {!isMobile && <Text style={styles.trustSub}>QR, Ngân hàng & COD</Text>}
                </View>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={[styles.trustBar, isMobile && styles.trustBarMobile]}>
              <View style={[styles.trustItem, isMobile && styles.trustItemMobile]}>
                <View style={styles.trustIconWrap}>
                  <Truck size={15} color="#6B442A" />
                </View>
                <View style={styles.trustTextWrap}>
                  <Text style={[styles.trustTitle, isMobile && styles.trustTitleMobile]}>
                    {isMobile ? 'Giao toàn quốc' : 'Giao hàng toàn quốc'}
                  </Text>
                  {!isMobile && <Text style={styles.trustSub}>Freeship 0₫ mọi đơn</Text>}
                </View>
              </View>
              <View style={styles.trustDivider} />
              <View style={[styles.trustItem, isMobile && styles.trustItemMobile]}>
                <View style={styles.trustIconWrap}>
                  <HeartHandshake size={15} color="#6B442A" />
                </View>
                <View style={styles.trustTextWrap}>
                  <Text style={[styles.trustTitle, isMobile && styles.trustTitleMobile]}>
                    Len mềm mịn
                  </Text>
                  {!isMobile && <Text style={styles.trustSub}>An toàn & bền màu</Text>}
                </View>
              </View>
              <View style={styles.trustDivider} />
              <View style={[styles.trustItem, isMobile && styles.trustItemMobile]}>
                <View style={styles.trustIconWrap}>
                  <Gift size={15} color="#6B442A" />
                </View>
                <View style={styles.trustTextWrap}>
                  <Text style={[styles.trustTitle, isMobile && styles.trustTitleMobile]}>
                    {isMobile ? 'Đặt theo mẫu' : 'Nhận đặt theo mẫu'}
                  </Text>
                  {!isMobile && <Text style={styles.trustSub}>Tùy chỉnh màu & kích thước</Text>}
                </View>
              </View>
            </View>
          )}
        </View>
      )}

      {/* Grand Opening Campaign & 1-Tap Voucher Wallet */}
      {showHeroAndFeatured && <GrandOpeningPromoSection />}

      {/* Curated Featured Row (Pure horizontal ScrollView for zero VirtualizedList scroll jank) */}
      {showHeroAndFeatured && featuredProducts.length > 0 && (
        <View style={styles.featuredSection}>
          <SectionHeader
            title={HOME_FEATURED}
            subtitle="Những mẫu len thủ công được yêu thích nhất tại tiệm"
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={
              Platform.OS === 'web'
                ? ({
                    cursor: 'grab',
                    userSelect: 'none',
                    WebkitOverflowScrolling: 'touch',
                  } as any)
                : undefined
            }
            contentContainerStyle={[
              styles.featuredRow,
              isMobile && styles.featuredRowMobile,
            ]}>
            {featuredProducts.map((item) => (
              <ProductCard
                key={`featured-${item.id}`}
                product={item}
                variant="carousel"
                onPress={handleCardPress}
              />
            ))}
          </ScrollView>
        </View>
      )}

      {/* Featured 6 Curated Theme Combos ("🎁 Combo Tiết Kiệm") — placed ABOVE the 3 Major Product Lines so clicking the 3 product options directly filters the catalog right underneath */}
      {searchInput.trim().length === 0 && (
        <ComboShowcaseSection products={products} />
      )}

      {/* Major Product Lines: Tất cả dòng SP / Sản phẩm từ Len / Sản phẩm Kẽm nhung */}
      <View
        nativeID="catalog-filter-anchor"
        onLayout={(e) => {
          catalogSectionYRef.current = e.nativeEvent.layout.y;
        }}
        style={[styles.mainLineSection, isMobile && styles.mainLineSectionMobile]}>
        <TouchableOpacity
          style={[
            styles.mainLineCard,
            isMobile && styles.mainLineCardMobile,
            selectedMainLine === 'all' &&
              selectedCategory === 'All' &&
              styles.mainLineCardActive,
          ]}
          onPress={() => {
            setSelectedMainLine('all');
            setSelectedCategory('All');
            scrollToCatalogSection();
          }}
          activeOpacity={0.8}>
          <View style={styles.mainLineEmojiCircle}>
            <Text style={styles.mainLineEmoji}>✨</Text>
          </View>
          <View style={styles.mainLineTextCol}>
            <Text
              style={[
                styles.mainLineTitle,
                selectedMainLine === 'all' &&
                  selectedCategory === 'All' &&
                  styles.mainLineTitleActive,
              ]}
              numberOfLines={1}>
              Tất cả dòng SP
            </Text>
            <Text style={styles.mainLineSub} numberOfLines={1}>
              {uniqueProducts.length} sản phẩm
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.mainLineCard,
            isMobile && styles.mainLineCardMobile,
            selectedMainLine === 'len' && styles.mainLineCardActive,
          ]}
          onPress={() => {
            setSelectedMainLine('len');
            setSelectedCategory('All');
            scrollToCatalogSection();
          }}
          activeOpacity={0.8}>
          <View style={[styles.mainLineEmojiCircle, { backgroundColor: '#F3E5D8' }]}>
            <Text style={styles.mainLineEmoji}>🧶</Text>
          </View>
          <View style={styles.mainLineTextCol}>
            <Text
              style={[
                styles.mainLineTitle,
                selectedMainLine === 'len' && styles.mainLineTitleActive,
              ]}
              numberOfLines={1}>
              Sản phẩm từ Len
            </Text>
            <Text style={styles.mainLineSub} numberOfLines={1}>
              {lenCount} mẫu đan móc
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.mainLineCard,
            isMobile && styles.mainLineCardMobile,
            selectedMainLine === 'kem_nhung' && styles.mainLineCardActivePink,
          ]}
          onPress={() => {
            setSelectedMainLine('kem_nhung');
            setSelectedCategory('All');
            scrollToCatalogSection();
          }}
          activeOpacity={0.8}>
          <View style={[styles.mainLineEmojiCircle, { backgroundColor: '#FCE8EE' }]}>
            <Text style={styles.mainLineEmoji}>🌸</Text>
          </View>
          <View style={styles.mainLineTextCol}>
            <Text
              style={[
                styles.mainLineTitle,
                selectedMainLine === 'kem_nhung' && styles.mainLineTitleActive,
              ]}
              numberOfLines={1}>
              Sản phẩm Kẽm nhung
            </Text>
            <Text style={styles.mainLineSub} numberOfLines={1}>
              {kemNhungCount} mẫu nhung mịn
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Main Catalog Filter & Sort Toolbar */}
      <View style={[styles.catalogToolbar, { marginTop: 18 }]}>
        <SectionHeader
          title={
            selectedMainLine === 'kem_nhung' && selectedCategory === 'All'
              ? 'Sản phẩm Kẽm nhung'
              : selectedMainLine === 'len' && selectedCategory === 'All'
                ? 'Sản phẩm từ Len'
                : selectedCategory === 'All'
                  ? HOME_ALL_PRODUCTS
                  : getCategoryLabel(selectedCategory)
          }
          subtitle={`${filteredProducts.length} mẫu nhận đặt đan thủ công theo yêu cầu`}
        />

        {/* Category Filter Chips */}
        <CategoryChips
          categories={
            selectedMainLine === 'len'
              ? [
                  'All',
                  ...shopCategories
                    .filter((c) => {
                      if (c.craftLine === 'len') return true;
                      return uniqueProducts.some(
                        (p) =>
                          (p.category === c.id || p.subCategory === c.id) &&
                          !isVelvetWireProduct(p)
                      );
                    })
                    .map((c) => c.id),
                ]
              : selectedMainLine === 'kem_nhung'
                ? [
                    'All',
                    ...shopCategories
                      .filter((c) => {
                        if (c.craftLine === 'kem_nhung') return true;
                        return uniqueProducts.some(
                          (p) =>
                            (p.category === c.id || p.subCategory === c.id) &&
                            isVelvetWireProduct(p)
                        );
                      })
                      .map((c) => c.id),
                  ]
                : ['All', ...shopCategories.map((c) => c.id)]
          }
          selected={selectedCategory}
          onSelect={(cat) => {
            if (cat === 'VelvetWire') {
              setSelectedMainLine('kem_nhung');
              setSelectedCategory('All');
            } else {
              setSelectedCategory(cat);
              if (cat !== 'All' && selectedMainLine !== 'all') {
                const hasMatchInLine = uniqueProducts.some(
                  (p) =>
                    (p.category === cat || p.subCategory === cat) &&
                    (selectedMainLine === 'kem_nhung'
                      ? isVelvetWireProduct(p)
                      : !isVelvetWireProduct(p))
                );
                if (!hasMatchInLine) {
                  const catLine = getCategoryCraftLine(cat);
                  setSelectedMainLine(catLine || 'all');
                }
              }
            }
          }}
        />

        {/* Quick Sort Bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={Platform.OS === 'web' ? ({ cursor: 'grab', userSelect: 'none' } as any) : undefined}
          contentContainerStyle={[styles.sortRow, isMobile && styles.sortRowMobile]}>
          <View style={styles.sortLabelPill}>
            <SlidersHorizontal size={13} color={COLORS.mediumText} />
            <Text style={styles.sortLabelText}>Sắp xếp:</Text>
          </View>
          {SORT_OPTIONS.map((opt) => {
            const active = sortBy === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.sortChip, active && styles.sortChipActive]}
                onPress={() => setSortBy(opt.key)}
                activeOpacity={0.75}>
                <Text style={[styles.sortChipText, active && styles.sortChipTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Admin Pin Manager Bar for "Tất cả sản phẩm" */}
        {isAdmin && (
          <View
            style={[
              styles.adminPinBar,
              isMobile && styles.adminPinBarMobile,
              pinnedProductsList.length === 0 && styles.adminPinBarEmpty,
            ]}>
            {pinnedProductsList.length > 0 ? (
              <>
                <View style={styles.adminPinBarHeader}>
                  <View style={styles.adminPinTitleRow}>
                    <Pin size={13} color="#9A3412" fill="#9A3412" />
                    <Text style={styles.adminPinTitle}>
                      Đang ghim {pinnedProductsList.length} SP đầu mục Tất cả sản phẩm
                    </Text>
                    {pinSyncState === 'saving' && (
                      <Text style={styles.adminPinSyncBadge}>Đang lưu...</Text>
                    )}
                    {pinSyncState === 'saved' && (
                      <Text style={[styles.adminPinSyncBadge, styles.adminPinSyncSaved]}>
                        ✓ Đã đồng bộ
                      </Text>
                    )}
                    {pinSyncState === 'error' && (
                      <Text style={[styles.adminPinSyncBadge, styles.adminPinSyncErr]}>
                        ⚠️ Lỗi đồng bộ
                      </Text>
                    )}
                  </View>
                  <TouchableOpacity
                    style={styles.adminPinClearBtn}
                    onPress={() => void clearAllPinnedProducts()}
                    activeOpacity={0.8}>
                    <Text style={styles.adminPinClearText}>Bỏ ghim hết</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.adminPinChipsScroll}>
                  {pinnedProductsList.map((item, idx) => (
                    <View key={`pin-chip-${item.id}`} style={styles.adminPinChip}>
                      <View style={styles.adminPinRankDot}>
                        <Text style={styles.adminPinRankText}>#{idx + 1}</Text>
                      </View>
                      {item.image && typeof item.image === 'string' ? (
                        <Image
                          source={{ uri: item.image }}
                          style={styles.adminPinThumb}
                          resizeMode="cover"
                        />
                      ) : null}
                      <Text style={styles.adminPinName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <TouchableOpacity
                        style={[
                          styles.adminPinMoveBtn,
                          idx === 0 && styles.adminPinMoveBtnDisabled,
                        ]}
                        disabled={idx === 0}
                        onPress={() => void movePinnedProduct(item.id, 'up')}
                        hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}>
                        <ChevronLeft size={13} color="#5C4332" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.adminPinMoveBtn,
                          idx === pinnedProductsList.length - 1 &&
                            styles.adminPinMoveBtnDisabled,
                        ]}
                        disabled={idx === pinnedProductsList.length - 1}
                        onPress={() => void movePinnedProduct(item.id, 'down')}
                        hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}>
                        <ChevronRight size={13} color="#5C4332" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.adminPinRemoveBtn}
                        onPress={() => void togglePinProduct(item.id)}
                        hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}>
                        <X size={12} color="#991B1B" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </>
            ) : (
              <View style={styles.adminPinHintRow}>
                <Pin size={13} color="#78563E" />
                <Text style={styles.adminPinHintText}>
                  Mẹo Admin: Bấm biểu tượng Ghim ở góc phải thẻ sản phẩm bên dưới để đẩy mẫu lên đầu mục Tất cả sản phẩm.
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
    </View>
  );

  const ListEmpty = (
    <View style={[styles.constrainedContent, styles.empty]}>
      <Text style={styles.emptyEmoji}>🧶</Text>
      <Text style={styles.emptyText}>{HOME_EMPTY_TITLE}</Text>
      <Text style={styles.emptySubtext}>{HOME_EMPTY_SUBTEXT}</Text>
      {(selectedCategory !== 'All' || selectedMainLine !== 'all' || searchInput.length > 0) && (
        <TouchableOpacity
          style={styles.resetFilterBtn}
          onPress={() => {
            setSelectedMainLine('all');
            setSelectedCategory('All');
            setSearchInput('');
            setSortBy('popular');
          }}>
          <Text style={styles.resetFilterText}>Xem lại tất cả sản phẩm</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  const handleScrollToTop = useCallback(() => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const ListFooter = (
    <View style={styles.footerOuter}>
      {hasMore && filteredProducts.length > 0 && (
        <View style={[styles.constrainedContent, { width: containerMaxWidth, maxWidth: containerMaxWidth }]}>
          <TouchableOpacity style={styles.loadMoreBtn} onPress={handleEndReached}>
            <Text style={styles.loadMoreText}>Xem thêm sản phẩm</Text>
          </TouchableOpacity>
        </View>
      )}
      <BoutiqueFooter
        onSelectCategory={setSelectedCategory}
        onScrollToTop={handleScrollToTop}
      />
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={[styles.scroll, styles.constrainedContent]}>
          <HomeSkeleton />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Warm Beige & Latte Vertical Gradient + Decorative Geometric Large Orbs/Circles */}
      <View style={styles.meshLayer}>
        <View style={styles.meshBase} />
        <View style={styles.bgCircleTopRight} />
        <View style={styles.bgCircleTopRightRing} />
        <View style={styles.bgCircleUpperLeft} />
        <View style={styles.bgCircleMidLeft} />
        <View style={styles.bgCircleMidRightRing} />
      </View>

      {TopNavBar}

      <FlatList
        ref={flatListRef}
        key={`grid-${numColumns}`}
        data={filteredProducts}
        keyExtractor={(item) => item.id}
        renderItem={renderProductItem}
        numColumns={numColumns}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        ListFooterComponent={ListFooter}
        columnWrapperStyle={
          filteredProducts.length > 0
            ? [styles.columnWrapper, isMobile && styles.columnWrapperMobile]
            : undefined
        }
        contentContainerStyle={[
          filteredProducts.length === 0 ? styles.listContent : undefined,
          { paddingTop: headerHeight },
        ]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={12}
        maxToRenderPerBatch={8}
        windowSize={11}
        scrollEventThrottle={16}
        onScroll={handleHomeScroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.5}
      />

      {!isAdmin && <LiveSocialProofToast />}

      {showShareWebModal ? (
        <ShareModal
          visible={showShareWebModal}
          onClose={() => setShowShareWebModal(false)}
          type="website"
          title="Tiệm Cuộn Len Handmade (tiemcuonlen.shop)"
          subtitle="🧶 Chuyên sản phẩm Len thủ công & Kẽm nhung đặt làm theo mẫu"
          priceText="Freeship 0₫ mọi đơn toàn quốc"
          url={PUBLIC_SHOP_URL}
          shareText={`🧶 Tiệm Cuộn Len Handmade — Chuyên đan móc len thủ công & hoa kẽm nhung theo yêu cầu (móc khoá, thú bông, bó hoa, túi xách, phụ kiện).\n🎁 Có tuỳ chọn Set Quà Tặng Đặc Biệt xinh xắn, miễn phí vận chuyển (Freeship 0₫) cho mọi đơn hàng toàn quốc!`}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#E9DCCB',
  },
  scroll: {
    flex: 1,
  },
  ambientWrap: {
    flex: 1,
  },
  meshLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
  },
  // Warm Beige & Latte smooth vertical linear-gradient (#E9DCCB -> #F4ECE1 -> #FAF6F0 -> #EDE1D1)
  meshBase: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#F4ECE1',
    ...Platform.select<ViewStyle>({
      web: {
        backgroundImage:
          'linear-gradient(180deg, #E9DCCB 0%, #EFE4D6 26%, #F4ECE1 54%, #FAF6F0 84%, #EDE1D1 100%)',
      } as any,
      default: {},
    }),
  },
  // Decorative Big Circles (220px - 480px) — clean geometric soft orbs & fine architectural outline rings
  bgCircleTopRight: {
    position: 'absolute',
    top: -110,
    right: -90,
    width: 460,
    height: 460,
    borderRadius: 230,
    backgroundColor: '#D8C3A8',
    opacity: 0.42,
    ...Platform.select<ViewStyle>({
      web: { filter: 'blur(3px)' } as any,
      default: {},
    }),
  },
  bgCircleTopRightRing: {
    position: 'absolute',
    top: 40,
    right: 110,
    width: 310,
    height: 310,
    borderRadius: 155,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: 'rgba(201, 179, 151, 0.48)',
  },
  bgCircleUpperLeft: {
    position: 'absolute',
    top: 90,
    left: -120,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: '#DECBB5',
    opacity: 0.36,
    ...Platform.select<ViewStyle>({
      web: { filter: 'blur(2px)' } as any,
      default: {},
    }),
  },
  bgCircleMidLeft: {
    position: 'absolute',
    top: '44%' as any,
    left: -150,
    width: 420,
    height: 420,
    borderRadius: 210,
    backgroundColor: '#E3D4C0',
    opacity: 0.38,
    ...Platform.select<ViewStyle>({
      web: { filter: 'blur(3px)' } as any,
      default: {},
    }),
  },
  bgCircleMidRightRing: {
    position: 'absolute',
    top: '56%' as any,
    right: -80,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: 'rgba(201, 179, 151, 0.44)',
  },
  constrainedContent: {
    width: '100%',
    maxWidth: MAX_CONTAINER_WIDTH,
    alignSelf: 'center',
  },
  listContent: {
    flexGrow: 1,
  },
  columnWrapper: {
    width: '100%',
    maxWidth: MAX_CONTAINER_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: 24,
    gap: GAP,
  },
  columnWrapperMobile: {
    paddingHorizontal: 12,
    gap: 10,
  },
  // Sticky full-width Header bar: warm frosted sand-beige glass (bg-[#E9DCCB]/75 backdrop-blur-md)
  stickyHeaderOuter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    width: '100%',
    zIndex: 30,
    backgroundColor: 'rgba(233, 220, 203, 0.76)',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(107, 68, 42, 0)',
    ...Platform.select<ViewStyle>({
      web: {
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        transitionProperty: 'border-bottom-color, background-color, box-shadow',
        transitionDuration: '220ms',
      } as any,
      default: {},
    }),
  },
  stickyHeaderOuterScrolled: {
    backgroundColor: 'rgba(244, 236, 225, 0.88)',
    borderBottomColor: 'rgba(107, 68, 42, 0.14)',
    shadowColor: '#3D2B1F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  headerInner: {
    width: '100%',
    maxWidth: MAX_CONTAINER_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  headerInnerMobile: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 16,
  },
  brandBlock: {
    flexShrink: 0,
  },
  brandBlockMobile: {
    flex: 1,
    minWidth: 0,
  },
  greeting: {
    fontSize: 11,
    color: '#6B5344',
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  iconActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.08)',
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  iconActionBtnMobile: {
    width: 35,
    height: 35,
    borderRadius: 18,
  },
  navTextPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.09)',
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  navTextPillLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#2C1E16',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -4,
    backgroundColor: '#A93A3A',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  favBadge: {
    backgroundColor: '#7C3A30',
  },
  badgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: '800',
  },
  userPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    padding: 4,
    paddingRight: 11,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.09)',
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  userPillMobile: {
    padding: 3,
    paddingRight: 3,
    borderRadius: 20,
  },
  userPillName: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#2C1E16',
    maxWidth: 115,
  },
  loginPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#3D2B1F',
    paddingHorizontal: 15,
    paddingVertical: 9.5,
    borderRadius: 999,
    borderWidth: 0,
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  loginPillBtnMobile: {
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  loginPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFDF9',
  },
  loginPillTextMobile: {
    fontSize: 12,
  },
  mobileSearchWrap: {
    marginTop: 10,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.12)',
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  searchContainerDesktop: {
    flex: 1,
    maxWidth: 440,
  },
  searchContainerMobile: {
    width: '100%',
  },
  searchContainerFocused: {
    borderColor: '#7C3A30',
  },
  searchIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F7F1E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    color: '#2C1E16',
    paddingVertical: 7,
  },
  clearSearchBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F3ECE2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Editorial Hero — flush with max-w-6xl px-6 (24px desktop, 12px mobile), zero outer box
  heroSection: {
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 6,
    gap: 22,
  },
  heroSectionMobile: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 16,
  },
  heroEditorialRow: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 36,
    paddingVertical: 6,
  },
  heroEditorialStack: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 20,
    paddingVertical: 2,
  },
  heroOrbFilled: {
    position: 'absolute',
    top: -18,
    right: 26,
    width: 310,
    height: 310,
    borderRadius: 155,
    backgroundColor: '#D8C3A8',
    opacity: 0.36,
    pointerEvents: 'none',
    ...Platform.select<ViewStyle>({
      web: { filter: 'blur(2px)' } as any,
      default: {},
    }),
  },
  heroOrbRing: {
    position: 'absolute',
    bottom: -24,
    right: 170,
    width: 224,
    height: 224,
    borderRadius: 112,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: 'rgba(201, 179, 151, 0.48)',
    pointerEvents: 'none',
  },
  heroAbove: {
    position: 'relative',
  },
  heroContentCol: {
    gap: 12,
  },
  heroContentColDesktop: {
    flex: 6,
    paddingRight: 8,
  },
  heroEyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(201, 179, 151, 0.5)',
  },
  heroEyebrowText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#6B442A',
    letterSpacing: 1.1,
  },
  heroTitle: {
    fontFamily: EDITORIAL_SERIF_FONT,
    fontSize: 32,
    fontWeight: '700',
    color: '#3D2B1F',
    lineHeight: 40,
    letterSpacing: -0.4,
  },
  heroTitleDesktop: {
    fontSize: 40,
    lineHeight: 50,
    letterSpacing: -0.6,
  },
  heroTitleMobile: {
    fontSize: 26,
    lineHeight: 33,
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    fontSize: 14.5,
    color: '#5C4537',
    lineHeight: 22,
    maxWidth: 500,
  },
  heroSubtitleMobile: {
    fontSize: 13,
    lineHeight: 19.5,
  },
  heroCtaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  // Warm coffee-brown primary CTA (#6B442A, hover #573520)
  heroCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#6B442A',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
    shadowColor: '#3D2415',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 3,
    ...Platform.select<ViewStyle>({
      web: {
        transitionProperty: 'background-color, transform, box-shadow',
        transitionDuration: '200ms',
        cursor: 'pointer',
      } as any,
      default: {},
    }),
  },
  heroCtaBtnHover: {
    backgroundColor: '#573520',
  },
  heroCtaBtnMobile: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  heroCtaBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFDF9',
    letterSpacing: 0.2,
  },
  // Clean warm cream-beige tags aligned with Beige & Latte palette
  heroFeatureTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.85)',
  },
  heroFeatureTagText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#3D2B1F',
  },
  // Right Column (40%): Magazine Editorial Arch Collage
  heroCollageCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  heroCollageColDesktop: {
    flex: 4,
  },
  heroCollageColCompact: {
    alignItems: 'center',
  },
  heroCollageCanvas: {
    width: 340,
    height: 296,
    position: 'relative',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  heroCollageCanvasMobile: {
    width: 280,
    height: 224,
  },
  // Main arched product portrait (rounded-t-full rounded-b-2xl)
  heroArchFrame: {
    width: 228,
    height: 278,
    borderTopLeftRadius: 114,
    borderTopRightRadius: 114,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    backgroundColor: '#FFFFFF',
    padding: 5,
    marginRight: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.08)',
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.09,
    shadowRadius: 20,
    elevation: 4,
  },
  heroArchFrameMobile: {
    width: 176,
    height: 212,
    borderTopLeftRadius: 88,
    borderTopRightRadius: 88,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    marginRight: 14,
  },
  heroArchFallback: {
    backgroundColor: '#F6EFE6',
  },
  heroArchImg: {
    width: '100%',
    height: '100%',
    borderTopLeftRadius: 108,
    borderTopRightRadius: 108,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
  },
  // Overlapping secondary product photo (bottom-left)
  heroSubPhotoCard: {
    position: 'absolute',
    left: 6,
    bottom: 12,
    width: 114,
    height: 124,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.08)',
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.11,
    shadowRadius: 16,
    elevation: 5,
  },
  heroSubPhotoCardMobile: {
    left: 4,
    bottom: 8,
    width: 88,
    height: 96,
    borderRadius: 14,
  },
  heroSubPhotoImg: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  // Circular boutique logo seal (bottom-right)
  heroLogoSeal: {
    position: 'absolute',
    right: 0,
    bottom: 14,
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FFFFFF',
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.1)',
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
    overflow: 'hidden',
  },
  heroLogoSealMobile: {
    width: 54,
    height: 54,
    borderRadius: 27,
    bottom: 10,
  },
  heroLogoSealImg: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
  },
  // Ultra-slim USP bar: hairline borders top & bottom (border-y border-stone-200/70 py-4)
  trustBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'transparent',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(130, 112, 98, 0.2)',
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  trustBarMobile: {
    paddingVertical: 10,
    paddingHorizontal: 2,
  },
  trustItem: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  trustItemMobile: {
    flexDirection: 'column',
    gap: 4,
  },
  trustTextWrap: {
    flexShrink: 1,
    minWidth: 0,
  },
  trustIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trustTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#2C1E16',
  },
  trustTitleMobile: {
    fontSize: 11,
    textAlign: 'center',
  },
  trustSub: {
    fontSize: 11.5,
    color: '#6B5344',
    marginTop: 1,
  },
  trustDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(130, 112, 98, 0.2)',
    marginHorizontal: 10,
  },
  featuredSection: {
    marginTop: 10,
  },
  featuredRow: {
    paddingHorizontal: 24,
    gap: GAP,
  },
  featuredRowMobile: {
    paddingHorizontal: 12,
    gap: 10,
  },
  catalogToolbar: {
    marginTop: 10,
    marginBottom: 6,
  },
  sortRow: {
    paddingHorizontal: 24,
    paddingBottom: 12,
    gap: 8,
    alignItems: 'center',
  },
  sortRowMobile: {
    paddingHorizontal: 12,
  },
  sortLabelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingRight: 4,
  },
  sortLabelText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#6B5344',
  },
  sortChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.75)',
    ...Platform.select<ViewStyle>({
      web: { backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' } as any,
      default: {},
    }),
  },
  sortChipActive: {
    backgroundColor: '#6B442A',
    borderColor: '#6B442A',
  },
  sortChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#5C4537',
  },
  sortChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: SPACING.xxxl,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: SPACING.md,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#2C1E16',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#6B5344',
    marginTop: SPACING.xs,
  },
  resetFilterBtn: {
    marginTop: 14,
    backgroundColor: '#7C3A30',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  resetFilterText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  loadMoreBtn: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 24,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: SPACING.md,
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.12)',
    marginBottom: SPACING.xl,
  },
  loadMoreText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#2C1E16',
  },
  footerOuter: {
    width: '100%',
    marginTop: SPACING.xl,
  },
  tearFooterWrapper: {
    width: '100%',
    maxWidth: MAX_CONTAINER_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: 24,
    marginTop: SPACING.md,
    borderRadius: 28,
    overflow: 'hidden',
  },
  tearFooterWrapperMobile: {
    paddingHorizontal: 12,
    borderRadius: 22,
  },
  mainLineSection: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 24,
    marginTop: 22,
    marginBottom: 12,
  },
  mainLineSectionMobile: {
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    gap: 8,
  },
  mainLineCard: {
    flex: 1,
    minWidth: 150,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.75)',
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
    ...Platform.select<ViewStyle>({
      web: { backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' } as any,
      default: {},
    }),
  },
  mainLineCardMobile: {
    minWidth: '47%',
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  mainLineCardActive: {
    backgroundColor: '#EFE4D6',
    borderColor: '#6B442A',
  },
  mainLineCardActivePink: {
    backgroundColor: '#EFE4D6',
    borderColor: '#7C4D34',
  },
  mainLineEmojiCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F7F1E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainLineEmoji: {
    fontSize: 18,
  },
  mainLineTextCol: {
    flex: 1,
  },
  mainLineTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#2C1E16',
  },
  mainLineTitleActive: {
    color: '#2C1E16',
    fontWeight: '800',
  },
  mainLineSub: {
    fontSize: 11.5,
    color: '#6B5344',
    marginTop: 1,
    fontWeight: '500',
  },
  /* Admin Pin Manager Bar inside All Products */
  adminPinBar: {
    marginHorizontal: 24,
    marginTop: 10,
    marginBottom: 4,
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  adminPinBarMobile: {
    marginHorizontal: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  adminPinBarEmpty: {
    backgroundColor: 'rgba(255, 253, 249, 0.78)',
    borderStyle: 'dashed',
    borderColor: '#C9B29B',
    paddingVertical: 7,
  },
  adminPinBarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  adminPinTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
    minWidth: 180,
  },
  adminPinTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#7C2D12',
  },
  adminPinSyncBadge: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  adminPinSyncSaved: {
    color: '#065F46',
    backgroundColor: '#D1FAE5',
  },
  adminPinSyncErr: {
    color: '#991B1B',
    backgroundColor: '#FEE2E2',
  },
  adminPinClearBtn: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  adminPinClearText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#991B1B',
  },
  adminPinChipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 2,
  },
  adminPinChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 999,
    paddingVertical: 4,
    paddingLeft: 5,
    paddingRight: 6,
  },
  adminPinRankDot: {
    backgroundColor: '#B45309',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  adminPinRankText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FFFDF9',
  },
  adminPinThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F3ECE2',
  },
  adminPinName: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#3D2B1F',
    maxWidth: 120,
  },
  adminPinMoveBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F3ECE2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminPinMoveBtnDisabled: {
    opacity: 0.35,
  },
  adminPinRemoveBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminPinHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  adminPinHintText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#6B4E3B',
    lineHeight: 16,
  },
});
