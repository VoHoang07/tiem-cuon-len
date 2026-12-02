import { CategoryChips } from '@/components/CategoryChips';
import { COLORS, SHADOWS, SPACING } from '@/constants/theme';
import { useAuth } from '@/store/AuthContext';
import { useProducts } from '@/store/ProductContext';
import { useShop } from '@/store/ShopContext';
import { Category, Product } from '@/types/product';
import { formatVND } from '@/utils/formatCurrency';
import { getCategoryEmoji, getCategoryLabel } from '@/utils/getCategoryEmoji';
import {
    AdminProductDraft,
    deleteAdminDraft,
    loadAdminDrafts,
} from '@/utils/productDraftStore';
import {
    formatSoldCount,
    getRealProductReviewStats,
    getRealProductSoldCount,
} from '@/utils/productMetrics';
import { useFocusEffect, useRouter } from 'expo-router';
import {
    AlertTriangle,
    ArrowDown,
    ArrowUp,
    ChevronLeft,
    Edit3,
    FileText,
    Home,
    Layers,
    Package,
    Pin,
    Plus,
    Search,
    Trash2,
    X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    FlatList,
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

export default function ManageProductsScreen() {
  const router = useRouter();
  const { products, removeProduct } = useShop();
  const {
    importProductsFromRawData,
    shopCategories,
    addShopCategory,
    removeShopCategory,
    resetShopCategories,
    pinnedProductIds,
    pinSyncState,
    togglePinProduct,
    movePinnedProduct,
    clearAllPinnedProducts,
  } = useProducts();
  const { role, isLoading } = useAuth();
  const { width: rawWidth } = useWindowDimensions();
  const isMobile = (rawWidth > 0 ? rawWidth : 390) < 640;

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<Category>('All');
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);
  const [drafts, setDrafts] = useState<AdminProductDraft[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showCatManager, setShowCatManager] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatEmoji, setNewCatEmoji] = useState('🧢');
  const [newCatLine, setNewCatLine] = useState<'len' | 'kem_nhung'>('len');

  const handleImportFile = useCallback(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.json,text/csv,application/json';
    input.onchange = async (e: any) => {
      const file = e?.target?.files?.[0];
      if (!file) return;
      setIsImporting(true);
      setImportMessage(null);
      try {
        const text = await file.text();
        const count = await importProductsFromRawData(text);
        if (count > 0) {
          setImportMessage({
            type: 'success',
            text: `Đã khôi phục và đồng bộ thành công ${count} sản phẩm lên hệ thống mới!`,
          });
        } else {
          setImportMessage({
            type: 'error',
            text: 'Không tìm thấy sản phẩm hợp lệ trong file CSV/JSON vừa chọn.',
          });
        }
      } catch {
        setImportMessage({
          type: 'error',
          text: 'Lỗi đọc file CSV/JSON. Vui lòng thử lại.',
        });
      } finally {
        setIsImporting(false);
      }
    };
    input.click();
  }, [importProductsFromRawData]);

  const refreshDrafts = useCallback(async () => {
    const list = await loadAdminDrafts();
    setDrafts(list);
  }, []);

  useEffect(() => {
    void refreshDrafts();
  }, [refreshDrafts]);

  useFocusEffect(
    useCallback(() => {
      void refreshDrafts();
    }, [refreshDrafts])
  );

  const handleDeleteDraft = async (draft: AdminProductDraft) => {
    const next = await deleteAdminDraft(draft.id);
    setDrafts(next);
  };

  const pinnedRankMap = useMemo(() => {
    const map = new Map<string, number>();
    pinnedProductIds.forEach((id, idx) => {
      map.set(id, idx + 1);
    });
    return map;
  }, [pinnedProductIds]);

  const pinnedProductsList = useMemo(() => {
    const byId = new Map<string, Product>();
    for (const p of products) {
      byId.set(p.id, p);
    }
    const ordered: Product[] = [];
    for (const pid of pinnedProductIds) {
      const match = byId.get(pid);
      if (match) ordered.push(match);
    }
    return ordered;
  }, [products, pinnedProductIds]);

  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (showPinnedOnly) {
      list = list.filter((p) => pinnedRankMap.has(p.id));
    }
    if (selectedCategory !== 'All') {
      list = list.filter((p) => p.category === selectedCategory);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.material.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      const pinA = pinnedRankMap.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const pinB = pinnedRankMap.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      if (pinA !== pinB) return pinA - pinB;
      return 0;
    });
    return list;
  }, [products, selectedCategory, search, showPinnedOnly, pinnedRankMap]);

  const madeToOrderCount = useMemo(
    () => products.filter((p) => p.isMadeToOrder !== false).length,
    [products]
  );
  const readyStockCount = useMemo(
    () => products.filter((p) => p.isMadeToOrder === false).length,
    [products]
  );

  // Access control: redirect customer to home
  if (!isLoading && role !== 'admin') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.accessDenied}>
          <Text style={styles.accessDeniedText}>Bạn không có quyền truy cập</Text>
        </View>
      </SafeAreaView>
    );
  }

  const handleDelete = (product: Product) => {
    if (Platform.OS === 'web') {
      removeProduct(product.id);
      return;
    }
    Alert.alert(
      'Xóa sản phẩm',
      `Bạn có chắc muốn xóa "${product.name}" không?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => removeProduct(product.id),
        },
      ]
    );
  };

  const renderItem = ({ item }: { item: Product }) => {
    const revStats = getRealProductReviewStats(item);
    const soldCount = getRealProductSoldCount(item);
    const pinRank = pinnedRankMap.get(item.id) ?? null;
    const isPinned = pinRank !== null;
    return (
      <View style={styles.constrainedRow}>
        <TouchableOpacity
          style={[
            styles.productItem,
            isMobile && styles.productItemMobile,
            isPinned && styles.productItemPinned,
          ]}
          onPress={() => router.push(`/product/${item.id}`)}
          activeOpacity={0.8}>
          <View style={styles.productImageContainer}>
            {item.image ? (
              <Image
                source={typeof item.image === 'string' ? { uri: item.image } : (item.image as any)}
                style={styles.productThumb}
                resizeMode="cover"
              />
            ) : (
              <Text style={styles.productEmoji}>
                {getCategoryEmoji(item.category)}
              </Text>
            )}
          </View>

          <View style={styles.productInfo}>
            <Text style={styles.productName} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.productPrice}>
              {formatVND(item.price)}
            </Text>
            <View style={[styles.productMeta, { flexWrap: 'wrap' }]}>
              {isPinned && (
                <View style={styles.pinnedRankPill}>
                  <Pin size={10} color="#FFFDF9" fill="#FFFDF9" />
                  <Text style={styles.pinnedRankPillText}>Ghim #{pinRank}</Text>
                </View>
              )}
              <View
                style={[
                  styles.stockPill,
                  item.isMadeToOrder === false && item.quantity <= 2 && styles.stockPillLow,
                ]}>
                <Text
                  style={[
                    styles.productStock,
                    item.isMadeToOrder === false && item.quantity <= 2 && styles.productStockLow,
                  ]}>
                  Đã bán {formatSoldCount(soldCount)}
                  {item.isMadeToOrder === false ? ` • Kho: ${item.quantity}` : ''}
                </Text>
              </View>
              {revStats.hasReviews && revStats.averageRating !== null ? (
                <Text style={[styles.productCategory, { color: '#B45309', fontWeight: '700' }]}>
                  ★ {revStats.averageRating.toFixed(1)} ({revStats.reviewCount})
                </Text>
              ) : (
                <Text style={styles.productCategory}>☆ Chưa đánh giá</Text>
              )}
              <Text style={styles.productCategory}>
                {getCategoryEmoji(item.category)} {getCategoryLabel(item.category)}
              </Text>
            </View>
          </View>

          <View style={[styles.productActions, isMobile && styles.productActionsMobile]}>
            <TouchableOpacity
              style={[
                styles.pinBtn,
                isMobile && styles.actionBtnCompact,
                isPinned && styles.pinBtnActive,
              ]}
              onPress={(e: any) => {
                e?.stopPropagation?.();
                void togglePinProduct(item.id);
              }}
              accessibilityLabel={
                isPinned ? 'Bỏ ghim sản phẩm' : 'Ghim lên đầu mục Tất cả sản phẩm'
              }>
              <Pin
                size={15}
                color={isPinned ? '#FFFDF9' : '#3D2B1F'}
                fill={isPinned ? '#FFFDF9' : 'transparent'}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.editBtn, isMobile && styles.actionBtnCompact]}
              onPress={(e: any) => {
                e?.stopPropagation?.();
                router.push(`/edit-product/${item.id}`);
              }}>
              <Edit3 size={16} color="#3D2B1F" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.deleteBtn, isMobile && styles.actionBtnCompact]}
              onPress={(e: any) => {
                e?.stopPropagation?.();
                handleDelete(item);
              }}>
              <Trash2 size={16} color={COLORS.error} />
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  const ListHeader = (
    <View style={styles.constrained}>
      {/* Header */}
      <View style={[styles.header, isMobile && styles.headerMobile]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/');
            }}
            style={styles.backBtn}>
            <ChevronLeft size={22} color={COLORS.darkText} />
          </TouchableOpacity>
          {!isMobile && (
            <TouchableOpacity style={styles.backBtn} onPress={() => router.replace('/')}>
              <Home size={19} color={COLORS.darkText} />
            </TouchableOpacity>
          )}
        </View>
        <Text
          style={[styles.headerTitle, isMobile && styles.headerTitleMobile]}
          numberOfLines={1}>
          Quản lý kho sản phẩm
        </Text>
        <TouchableOpacity
          style={styles.headerAddBtn}
          onPress={() => router.push('/add-product')}>
          <Plus size={17} color="#3D2B1F" />
          <Text style={styles.headerAddText}>Thêm</Text>
        </TouchableOpacity>
      </View>

      {/* Stats */}
      <View style={[styles.statsRow, isMobile && styles.statsRowMobile]}>
        <View style={styles.statCard}>
          <Package size={19} color="#3D2B1F" />
          <Text style={styles.statNumber}>{products.length}</Text>
          <Text style={styles.statLabel} numberOfLines={1}>Mẫu sản phẩm</Text>
        </View>
        <View style={styles.statCard}>
          <Layers size={19} color="#3D2B1F" />
          <Text style={styles.statNumber}>{madeToOrderCount}</Text>
          <Text style={styles.statLabel} numberOfLines={1}>Mẫu Order</Text>
        </View>
        <View style={styles.statCard}>
          <AlertTriangle size={19} color="#3D2B1F" />
          <Text style={styles.statNumber}>{readyStockCount}</Text>
          <Text style={styles.statLabel} numberOfLines={1}>Mẫu có sẵn</Text>
        </View>
      </View>

      {/* Add Product & CSV Restore Buttons */}
      <View style={[styles.actionRowWrap, isMobile && styles.actionRowWrapMobile]}>
        <TouchableOpacity
          style={[styles.addBtn, styles.actionBtnFlex]}
          onPress={() => router.push('/add-product')}
          activeOpacity={0.85}>
          <Plus size={20} color="#3D2B1F" />
          <Text style={styles.addBtnText}>Thêm sản phẩm thủ công mới</Text>
        </TouchableOpacity>

        {Platform.OS === 'web' && (
          <TouchableOpacity
            style={[styles.importCsvBtn, isImporting && { opacity: 0.65 }]}
            onPress={handleImportFile}
            disabled={isImporting}
            activeOpacity={0.85}>
            <FileText size={18} color="#5C4332" />
            <Text style={styles.importCsvBtnText}>
              {isImporting ? 'Đang khôi phục & đồng bộ...' : 'Nhập CSV / JSON khôi phục'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {importMessage && (
        <View
          style={[
            styles.importFeedbackBanner,
            isMobile && styles.addBtnMobile,
            importMessage.type === 'error' && styles.importFeedbackBannerError,
          ]}>
          <Text
            style={[
              styles.importFeedbackText,
              importMessage.type === 'error' && styles.importFeedbackTextError,
            ]}>
            {importMessage.text}
          </Text>
        </View>
      )}

      {/* Admin Saved Drafts Section (Only visible to Admin) */}
      {drafts.length > 0 && (
        <View style={[styles.draftsSectionBox, isMobile && styles.draftsSectionBoxMobile]}>
          <View style={styles.draftsHeaderRow}>
            <FileText size={16} color="#92400E" />
            <Text style={styles.draftsSectionTitle}>
              Bản nháp đang lưu ({drafts.length}) — Chưa đăng lên kệ
            </Text>
          </View>
          <Text style={styles.draftsSectionSub}>
            Bấm vào bản nháp để mở lại toàn bộ ảnh & thông tin đang nhập dở và đăng tiếp:
          </Text>

          {drafts.map((d, idx) => {
            const thumbUri =
              d.coverImage ||
              (d.colorOptions?.find((c) => typeof c.image === 'string')?.image as string | undefined) ||
              d.extraPhotos?.[0] ||
              null;
            const numPrice = Number((d.price || '').replace(/[^0-9]/g, ''));
            const photoCount =
              (d.coverImage ? 1 : 0) +
              (d.colorOptions?.filter((c) => Boolean(c.image)).length || 0) +
              (d.extraPhotos?.length || 0);

            return (
              <TouchableOpacity
                key={d.id || idx}
                style={styles.draftCardItem}
                onPress={() =>
                  router.push({
                    pathname: '/add-product',
                    params: { draftId: d.id },
                  })
                }
                activeOpacity={0.82}>
                <View style={styles.draftThumbWrap}>
                  {thumbUri ? (
                    <Image
                      source={{ uri: thumbUri }}
                      style={styles.productThumb}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text style={styles.productEmoji}>
                      {getCategoryEmoji(d.category || 'Crochet')}
                    </Text>
                  )}
                </View>

                <View style={styles.productInfo}>
                  <Text style={styles.productName} numberOfLines={1}>
                    {d.name?.trim() || `Bản nháp #${idx + 1} (Chưa đặt tên)`}
                  </Text>
                  <Text style={styles.draftMetaPrice}>
                    {numPrice > 0 ? formatVND(numPrice) : 'Chưa nhập giá'} • {photoCount} ảnh •{' '}
                    {d.colorOptions?.length || 1} phân loại
                  </Text>
                  <View style={styles.productMeta}>
                    <View style={styles.draftBadgePill}>
                      <Text style={styles.draftBadgeText}>📝 Bản nháp Admin</Text>
                    </View>
                    <Text style={styles.productCategory}>
                      {getCategoryEmoji(d.category || 'Crochet')}{' '}
                      {getCategoryLabel(d.category || 'Crochet')}
                    </Text>
                  </View>
                </View>

                <View style={styles.productActions}>
                  <TouchableOpacity
                    style={styles.resumeDraftBtn}
                    onPress={() =>
                      router.push({
                        pathname: '/add-product',
                        params: { draftId: d.id },
                      })
                    }>
                    <Edit3 size={15} color="#FFFDF9" />
                    <Text style={styles.resumeDraftBtnText}>Đăng tiếp</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => void handleDeleteDraft(d)}>
                    <Trash2 size={16} color={COLORS.error} />
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Pinned Products Order Manager (All Products Section) */}
      {pinnedProductsList.length > 0 && (
        <View
          style={[
            styles.pinnedSectionBox,
            isMobile && styles.pinnedSectionBoxMobile,
          ]}>
          <View style={styles.pinnedSectionHeader}>
            <View style={styles.pinnedSectionTitleWrap}>
              <Pin size={15} color="#9A3412" fill="#9A3412" />
              <Text style={styles.pinnedSectionTitle}>
                Đang ghim đầu mục Tất cả sản phẩm ({pinnedProductsList.length})
              </Text>
              {pinSyncState === 'saving' && (
                <Text style={styles.pinSyncChip}>Đang lưu...</Text>
              )}
              {pinSyncState === 'saved' && (
                <Text style={[styles.pinSyncChip, styles.pinSyncChipSaved]}>
                  ✓ Đã đồng bộ
                </Text>
              )}
              {pinSyncState === 'error' && (
                <Text style={[styles.pinSyncChip, styles.pinSyncChipError]}>
                  ⚠️ Lỗi đồng bộ
                </Text>
              )}
            </View>
            <TouchableOpacity
              style={styles.clearPinsBtn}
              onPress={() => void clearAllPinnedProducts()}
              activeOpacity={0.8}>
              <Text style={styles.clearPinsBtnText}>Bỏ ghim hết</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.pinnedSectionSub}>
            Dùng nút mũi tên để sắp xếp thứ tự hiển thị #1, #2... ngoài trang chủ:
          </Text>

          {pinnedProductsList.map((item, idx) => (
            <View key={`pinned-row-${item.id}`} style={styles.pinnedCardRow}>
              <View style={styles.pinnedOrderBadge}>
                <Text style={styles.pinnedOrderBadgeText}>#{idx + 1}</Text>
              </View>
              <View style={styles.pinnedThumbWrap}>
                {item.image ? (
                  <Image
                    source={
                      typeof item.image === 'string'
                        ? { uri: item.image }
                        : (item.image as any)
                    }
                    style={styles.productThumb}
                    resizeMode="cover"
                  />
                ) : (
                  <Text style={{ fontSize: 16 }}>
                    {getCategoryEmoji(item.category)}
                  </Text>
                )}
              </View>
              <View style={styles.pinnedRowInfo}>
                <Text style={styles.pinnedRowName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.pinnedRowPrice}>
                  {formatVND(item.price)}
                </Text>
              </View>
              <View style={styles.pinnedRowActions}>
                <TouchableOpacity
                  style={[
                    styles.pinOrderBtn,
                    idx === 0 && styles.pinOrderBtnDisabled,
                  ]}
                  disabled={idx === 0}
                  onPress={() => void movePinnedProduct(item.id, 'up')}>
                  <ArrowUp size={14} color="#3D2B1F" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.pinOrderBtn,
                    idx === pinnedProductsList.length - 1 &&
                      styles.pinOrderBtnDisabled,
                  ]}
                  disabled={idx === pinnedProductsList.length - 1}
                  onPress={() => void movePinnedProduct(item.id, 'down')}>
                  <ArrowDown size={14} color="#3D2B1F" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.pinUnpinRowBtn}
                  onPress={() => void togglePinProduct(item.id)}>
                  <X size={14} color={COLORS.error} />
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Search & Category Filter */}
      <View style={[styles.searchBar, isMobile && styles.searchBarMobile]}>
        <Search size={17} color={COLORS.mediumText} />
        <TextInput
          style={styles.searchInput}
          placeholder="Tìm sản phẩm trong kho..."
          placeholderTextColor={COLORS.lightText}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <X size={16} color={COLORS.mediumText} />
          </TouchableOpacity>
        )}
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          paddingHorizontal: isMobile ? 12 : SPACING.lg,
          marginTop: 4,
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: '#5C4332' }}>
            Danh mục ({shopCategories.length})
          </Text>
          <TouchableOpacity
            onPress={() => setShowPinnedOnly((v) => !v)}
            activeOpacity={0.8}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: showPinnedOnly ? '#B45309' : '#FFFBEB',
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: showPinnedOnly ? '#B45309' : '#F59E0B',
            }}>
            <Pin
              size={11}
              color={showPinnedOnly ? '#FFFDF9' : '#9A3412'}
              fill={showPinnedOnly ? '#FFFDF9' : 'transparent'}
            />
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '800',
                color: showPinnedOnly ? '#FFFDF9' : '#9A3412',
              }}>
              Đã ghim ({pinnedProductsList.length})
            </Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          onPress={() => setShowCatManager((v) => !v)}
          activeOpacity={0.75}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: '#EFE3D6',
            paddingHorizontal: 11,
            paddingVertical: 6,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: '#D8C3AD',
          }}>
          <Plus size={13} color="#3D2B1F" />
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#3D2B1F' }}>
            {showCatManager ? 'Đóng tuỳ chỉnh danh mục' : 'Thêm / Xoá danh mục'}
          </Text>
        </TouchableOpacity>
      </View>

      {showCatManager && (
        <View
          style={{
            marginHorizontal: isMobile ? 12 : SPACING.lg,
            marginTop: 8,
            backgroundColor: '#FFFDF9',
            borderRadius: 16,
            borderWidth: 1,
            borderColor: '#D8C3AD',
            padding: 12,
            gap: 10,
            ...SHADOWS.small,
          }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#3D2B1F' }}>
            Bấm dấu × trên danh mục để xoá bớt, hoặc nhập tên bên dưới để thêm danh mục mới:
          </Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {shopCategories.map((catItem) => (
              <View
                key={catItem.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: '#F3ECE2',
                  borderRadius: 999,
                  paddingHorizontal: 11,
                  paddingVertical: 6,
                  borderWidth: 1,
                  borderColor: '#E2D2C0',
                }}>
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: '#3D2B1F' }}>
                  {catItem.emoji} {catItem.label}
                </Text>
                {shopCategories.length > 1 && (
                  <TouchableOpacity
                    onPress={() => {
                      removeShopCategory(catItem.id);
                      if (selectedCategory === catItem.id) {
                        setSelectedCategory('All');
                      }
                    }}
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 9,
                      backgroundColor: '#FDF0ED',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 1,
                      borderColor: '#F5C9C0',
                    }}>
                    <X size={11} color={COLORS.error} />
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <TouchableOpacity
              onPress={() => setNewCatLine('len')}
              style={{
                paddingHorizontal: 11,
                paddingVertical: 6,
                borderRadius: 10,
                backgroundColor: newCatLine === 'len' ? '#5C4033' : '#FAF6F0',
                borderWidth: 1,
                borderColor: newCatLine === 'len' ? '#5C4033' : '#E2D4C4',
              }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  color: newCatLine === 'len' ? '#FFFDF9' : '#5C4738',
                }}>
                🧶 Thuộc dòng Len
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setNewCatLine('kem_nhung')}
              style={{
                paddingHorizontal: 11,
                paddingVertical: 6,
                borderRadius: 10,
                backgroundColor: newCatLine === 'kem_nhung' ? '#5C4033' : '#FAF6F0',
                borderWidth: 1,
                borderColor: newCatLine === 'kem_nhung' ? '#5C4033' : '#E2D4C4',
              }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  color: newCatLine === 'kem_nhung' ? '#FFFDF9' : '#5C4738',
                }}>
                🌸 Thuộc dòng Kẽm nhung
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6 }}>
            {[
              '🧢',
              '🔑',
              '🧶',
              '🌻',
              '👜',
              '🧸',
              '🧣',
              '🎀',
              '💐',
              '🪴',
              '🌸',
              '🎁',
              '✨',
            ].map((emo) => (
              <TouchableOpacity
                key={emo}
                onPress={() => setNewCatEmoji(emo)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: newCatEmoji === emo ? '#D8C3AD' : '#FAF6F0',
                  borderWidth: 1.5,
                  borderColor: newCatEmoji === emo ? '#8C684C' : '#E5D6C5',
                }}>
                <Text style={{ fontSize: 16 }}>{emo}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}>
            <TextInput
              style={{
                flex: 1,
                minWidth: 160,
                height: 40,
                backgroundColor: '#FAF6F0',
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#E2D4C4',
                paddingHorizontal: 12,
                fontSize: 13.5,
                color: COLORS.darkText,
              }}
              value={newCatLabel}
              onChangeText={setNewCatLabel}
              placeholder="Tên danh mục mới (VD: Mũ len, Hoa tốt nghiệp...)"
              placeholderTextColor={COLORS.lightText}
            />
            <TouchableOpacity
              onPress={() => {
                if (!newCatLabel.trim()) return;
                const added = addShopCategory({
                  label: newCatLabel.trim(),
                  emoji: newCatEmoji,
                  craftLine: newCatLine,
                });
                if (added) {
                  setNewCatLabel('');
                }
              }}
              style={{
                backgroundColor: '#5C4033',
                paddingHorizontal: 14,
                height: 40,
                borderRadius: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
              }}>
              <Plus size={15} color="#FFFDF9" />
              <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFDF9' }}>
                Thêm danh mục
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={resetShopCategories}
              style={{
                backgroundColor: '#F3ECE2',
                paddingHorizontal: 12,
                height: 40,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: '#D8C3AD',
              }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#5C4738' }}>
                Khôi phục mặc định
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <CategoryChips
        categories={['All', ...shopCategories.map((c) => c.id)]}
        selected={selectedCategory}
        onSelect={setSelectedCategory}
      />

      <Text style={styles.sectionTitle}>
        Danh sách sản phẩm ({filteredProducts.length})
      </Text>
    </View>
  );

  const ListEmpty = (
    <View style={[styles.constrained, styles.empty]}>
      <Package size={48} color={COLORS.lightText} />
      <Text style={styles.emptyText}>Không tìm thấy sản phẩm nào</Text>
      <Text style={styles.emptySubtext}>
        Nhấn "Thêm sản phẩm thủ công mới" để bổ sung mặt hàng vào kho
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  listContent: {
    paddingBottom: SPACING.xxxl + 90,
  },
  constrained: {
    width: '100%',
    maxWidth: 840,
    alignSelf: 'center',
  },
  constrainedRow: {
    width: '100%',
    maxWidth: 840,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: 8,
  },
  headerMobile: {
    paddingHorizontal: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFDF9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5D6C5',
    ...SHADOWS.small,
  },
  headerTitle: {
    flex: 1,
    fontSize: 19,
    fontWeight: '900',
    color: '#3D2B1F',
    textAlign: 'center',
  },
  headerTitleMobile: {
    fontSize: 17,
  },
  headerAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#D8C3AD',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C4AA90',
  },
  headerAddText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#3D2B1F',
  },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.lg,
    gap: 10,
    marginBottom: SPACING.md,
  },
  statsRowMobile: {
    paddingHorizontal: 12,
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFDF9',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5D6C5',
    ...SHADOWS.small,
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '900',
    color: '#3D2B1F',
    marginTop: 4,
  },
  statLabel: {
    fontSize: 11.5,
    color: COLORS.mediumText,
    marginTop: 2,
    fontWeight: '600',
    textAlign: 'center',
  },
  actionRowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
  },
  actionRowWrapMobile: {
    marginHorizontal: 12,
  },
  actionBtnFlex: {
    flex: 1,
    minWidth: 220,
    marginHorizontal: 0,
    marginBottom: 0,
  },
  importCsvBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFDF9',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: '#C4AA90',
    ...SHADOWS.small,
  },
  importCsvBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#5C4332',
  },
  importFeedbackBanner: {
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    backgroundColor: '#ECFDF5',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  importFeedbackBannerError: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  importFeedbackText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#065F46',
    textAlign: 'center',
  },
  importFeedbackTextError: {
    color: '#991B1B',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    backgroundColor: '#D8C3AD',
    marginHorizontal: SPACING.lg,
    borderRadius: 18,
    paddingVertical: 14,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: '#C4AA90',
    ...SHADOWS.small,
  },
  addBtnMobile: {
    marginHorizontal: 12,
  },
  addBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#3D2B1F',
  },
  draftsSectionBox: {
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    backgroundColor: '#FFFBEB',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    gap: 8,
  },
  draftsSectionBoxMobile: {
    marginHorizontal: 12,
    padding: 12,
  },
  draftsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  draftsSectionTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#92400E',
  },
  draftsSectionSub: {
    fontSize: 12,
    color: '#78350F',
    marginBottom: 4,
  },
  draftCardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFDF9',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 10,
  },
  draftThumbWrap: {
    width: 54,
    height: 54,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  draftMetaPrice: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#92400E',
  },
  draftBadgePill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  draftBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400E',
  },
  resumeDraftBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#92400E',
    paddingHorizontal: 11,
    height: 36,
    borderRadius: 10,
  },
  resumeDraftBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFDF9',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFDF9',
    marginHorizontal: SPACING.lg,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5D6C5',
    gap: 8,
  },
  searchBarMobile: {
    marginHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.darkText,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#3D2B1F',
    marginTop: 4,
    marginBottom: SPACING.sm,
    paddingHorizontal: 14,
  },
  productItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFDF9',
    borderRadius: 18,
    padding: 12,
    marginBottom: 10,
    marginHorizontal: SPACING.lg,
    borderWidth: 1,
    borderColor: '#E5D6C5',
    ...SHADOWS.small,
  },
  productItemMobile: {
    marginHorizontal: 12,
    padding: 10,
  },
  productImageContainer: {
    width: 60,
    height: 60,
    borderRadius: 14,
    backgroundColor: '#F3ECE2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
    overflow: 'hidden',
  },
  productThumb: {
    width: '100%',
    height: '100%',
  },
  productEmoji: {
    fontSize: 26,
  },
  productInfo: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  productName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#3D2B1F',
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.primary,
  },
  productMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  stockPill: {
    backgroundColor: '#F3ECE2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  stockPillLow: {
    backgroundColor: '#FEF3C7',
  },
  productStock: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#5C4332',
  },
  productStockLow: {
    color: '#B45309',
  },
  productCategory: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.mediumText,
  },
  productActions: {
    flexDirection: 'row',
    gap: 7,
    marginLeft: 8,
  },
  productActionsMobile: {
    gap: 5,
    marginLeft: 6,
  },
  actionBtnCompact: {
    width: 34,
    height: 34,
    borderRadius: 10,
  },
  productItemPinned: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFDF7',
  },
  pinnedRankPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#B45309',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  pinnedRankPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFDF9',
  },
  pinBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F3ECE2',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D8C3AD',
  },
  pinBtnActive: {
    backgroundColor: '#B45309',
    borderColor: '#9A3412',
  },
  pinnedSectionBox: {
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    backgroundColor: '#FFFBEB',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    padding: 13,
    gap: 8,
    ...SHADOWS.small,
  },
  pinnedSectionBoxMobile: {
    marginHorizontal: 12,
    padding: 11,
  },
  pinnedSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  pinnedSectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
    minWidth: 180,
  },
  pinnedSectionTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#7C2D12',
  },
  pinSyncChip: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pinSyncChipSaved: {
    color: '#065F46',
    backgroundColor: '#D1FAE5',
  },
  pinSyncChipError: {
    color: '#991B1B',
    backgroundColor: '#FEE2E2',
  },
  clearPinsBtn: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  clearPinsBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#991B1B',
  },
  pinnedSectionSub: {
    fontSize: 12,
    color: '#78350F',
    fontWeight: '600',
  },
  pinnedCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 8,
  },
  pinnedOrderBadge: {
    backgroundColor: '#B45309',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  pinnedOrderBadgeText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#FFFDF9',
  },
  pinnedThumbWrap: {
    width: 38,
    height: 38,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: '#F3ECE2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinnedRowInfo: {
    flex: 1,
    minWidth: 0,
  },
  pinnedRowName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#3D2B1F',
  },
  pinnedRowPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  pinnedRowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pinOrderBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#F3ECE2',
    borderWidth: 1,
    borderColor: '#D8C3AD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinOrderBtnDisabled: {
    opacity: 0.35,
  },
  pinUnpinRowBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#FDF0ED',
    borderWidth: 1,
    borderColor: '#F5C9C0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#D8C3AD',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#C4AA90',
  },
  deleteBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FDF0ED',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F5C9C0',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 60,
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.mediumText,
  },
  emptySubtext: {
    fontSize: 13,
    color: COLORS.lightText,
    textAlign: 'center',
  },
  accessDenied: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 120,
  },
  accessDeniedText: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.warmBrown,
  },
});
