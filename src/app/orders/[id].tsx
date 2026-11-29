import { ShopeeDeliveryRouteMap } from '@/components/ShopeeDeliveryRouteMap';
import {
    getOrderStatusColor,
    getOrderStatusLabel,
    ORDER_STATUS_NEXT,
} from '@/constants/orderStatus';
import { COLORS, SHADOWS, SPACING } from '@/constants/theme';
import { useAuth } from '@/store/AuthContext';
import { useChat } from '@/store/ChatContext';
import { useOrders } from '@/store/OrderContext';
import { useShop } from '@/store/ShopContext';
import type { Order, OrderStatus } from '@/types/order';
import {
    uploadImageToCloudMedia,
    validateBase64ImageUpload,
    validateWebFileUpload,
} from '@/utils/fileUploadGuard';
import { formatVND } from '@/utils/formatCurrency';
import {
    ADMIN_BOOKING_PORTALS,
    cancelAdminGoshipShipment,
    computeHandmadeCraftingSchedule,
    createAdminGoshipSpxShipment,
    exportOrdersToGoshipCsv,
    fetchAdminGoshipConfigStatus,
    fetchAdminGoshipLocations,
    fetchLiveCarrierJourney,
    fetchPublicWarehouseOrigin,
    formatShippingSlipForClipboard,
    getCachedGuestTrackedOrders,
    getCarrierTrackingUrl,
    getCodCollectAmount,
    getFullAddressString,
    HANDMADE_CRAFTING_STAGES,
    lookupPublicOrdersByPhoneOrCode,
    quoteAdminGoshipRates,
    saveAdminGoshipWarehouse,
    SHIPPING_CARRIERS,
    syncActiveOrdersWithGoship,
    updateAdminCraftingProgress,
    type AdminGoshipWarehouse,
    type GoshipLocationItem,
    type GoshipRateOption,
    type LiveCarrierCheckpoint,
    type PublicWarehouseOrigin,
    type SyncedOrderGoshipPayload,
} from '@/utils/shippingTracker';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
    Camera,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronUp,
    Clock,
    Copy,
    ExternalLink,
    Gift,
    LogIn,
    MapPin,
    MessageCircle,
    Package,
    Phone,
    QrCode,
    RefreshCw,
    Settings,
    Share2,
    ShieldCheck,
    Trash2,
    Truck,
    User as UserIcon,
    Video,
    X
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Linking,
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

function getTimelineStepIndex(status: OrderStatus): number {
  if (status === 'Đã hủy' || status === 'pending_payment') return -1;
  if (status === 'Hoàn thành') return 3;
  if (status === 'Đang giao') return 2;
  if (status === 'Đang xử lý' || status === 'Đang chuẩn bị hàng') return 1;
  return 0;
}

const TIMELINE_STEPS = [
  {
    key: 'ordered',
    title: 'Đã đặt đơn',
    desc: 'Tiếp nhận đơn hàng',
  },
  {
    key: 'crafting',
    title: 'Đan & Chuẩn bị mẫu',
    desc: 'Thủ công tỉ mỉ 5–6 ngày',
  },
  {
    key: 'shipping',
    title: 'Đang vận chuyển',
    desc: 'Bàn giao cho đơn vị ship',
  },
  {
    key: 'completed',
    title: 'Hoàn thành',
    desc: 'Khách đã nhận hàng',
  },
  {
    key: 'review',
    title: 'Đánh giá',
    desc: 'Nhận Gói Quà 60.000₫ & Mã ưu đãi',
  },
];

const QUICK_FEEDBACK_CHIPS = [
  '🧶 Đường móc tỉ mỉ, chắc tay',
  '🎁 Đóng gói hộp quà & thiệp rất xinh',
  '💝 Giống mẫu 100%, len mềm mịn',
  '🚚 Giao hàng cẩn thận, đáng tiền',
  '🌟 Chủ tiệm tư vấn dễ thương, nhiệt tình',
];

async function compressProofScreenshotWeb(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      if (typeof document === 'undefined') {
        resolve(rawDataUrl);
        return;
      }
      const img = new window.Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        try {
          const maxDim = 920;
          let w = img.naturalWidth || img.width || 600;
          let h = img.naturalHeight || img.height || 600;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export default function OrderDetailScreen() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const router = useRouter();
  const { orders, refetchOrders, updateOrderStatus, updateOrderShipping } = useOrders();
  const { user, role } = useAuth();
  const { products, addReview, addShopReview, refreshProductStats } = useShop();
  const { sendMessage, openChat } = useChat();
  const { width: rawWidth } = useWindowDimensions();
  const isMobile = (rawWidth > 0 ? rawWidth : 390) < 640;

  const isAdmin = role === 'admin';
  const [activeCompletedTab, setActiveCompletedTab] = useState<'detail' | 'review'>(
    tab === 'review' ? 'review' : 'detail'
  );
  useEffect(() => {
    if (tab === 'review') {
      setActiveCompletedTab('review');
    }
  }, [tab]);
  const [guestFetchedOrder, setGuestFetchedOrder] = useState<Order | null>(null);
  const [guestLoadingOrder, setGuestLoadingOrder] = useState(false);

  const cachedGuestMatch = useMemo(() => {
    const cached = getCachedGuestTrackedOrders();
    return cached.orders.find((o) => o.id === id) || null;
  }, [id]);

  const rawOrder = orders.find((o) => o.id === id);
  const [syncedOrderPatch, setSyncedOrderPatch] =
    useState<SyncedOrderGoshipPayload | null>(null);
  const isOwnerOfRawOrder = Boolean(
    rawOrder &&
      user &&
      (rawOrder.userId === user.id ||
        (user.email &&
          String(rawOrder.shippingAddress?.email || '')
            .toLowerCase()
            .trim() === user.email.toLowerCase().trim()))
  );
  // Logged-in owner / Admin gets full unmasked order; unauthenticated visitor gets privacy-masked public order!
  const baseOrder: Order | undefined =
    rawOrder && (isAdmin || isOwnerOfRawOrder)
      ? rawOrder
      : guestFetchedOrder || cachedGuestMatch || undefined;

  const order: Order | undefined = useMemo(() => {
    if (!baseOrder) return undefined;
    if (!syncedOrderPatch || syncedOrderPatch.id !== baseOrder.id) {
      return baseOrder;
    }
    return {
      ...baseOrder,
      shippingAddress: {
        ...baseOrder.shippingAddress,
        ...syncedOrderPatch.shippingAddress,
      },
    };
  }, [baseOrder, syncedOrderPatch]);

  // Live SPX / Goship Checkpoints state
  const [liveCheckpoints, setLiveCheckpoints] = useState<LiveCarrierCheckpoint[]>([]);
  const [loadingCheckpoints, setLoadingCheckpoints] = useState(false);

  // Admin Crafting Progress & Manual 2-Step Goship SPX Dispatch state
  const [craftingNoteInput, setCraftingNoteInput] = useState<string>(
    order?.shippingAddress?.craftingNote || ''
  );
  const [savingCraftStage, setSavingCraftStage] = useState<string | null>(null);
  const [craftSavedBanner, setCraftSavedBanner] = useState(false);

  const [hasGoshipToken, setHasGoshipToken] = useState(false);
  const [goshipWebhookUrl, setGoshipWebhookUrl] = useState(
    'https://www.tiemcuonlen.shop/api/shipping-tracker?webhook=goship'
  );
  const [showWarehouseEditor, setShowWarehouseEditor] = useState(false);
  const [showManualTools, setShowManualTools] = useState(false);
  const [warehouseDraft, setWarehouseDraft] = useState<AdminGoshipWarehouse>({
    senderName: 'Tiệm Cuộn Len',
    senderPhone: '0775111750',
    fromCity: 'Hồ Chí Minh',
    fromDistrict: 'Quận 8',
    fromWard: 'Phường 6',
    fromStreet: '2117A/5B Phạm Thế Hiển',
    fromCityCode: '',
    fromDistrictCode: '',
    fromWardCode: '',
  });
  const [publicWarehouseOrigin, setPublicWarehouseOrigin] =
    useState<PublicWarehouseOrigin | null>(null);
  const [savingWarehouse, setSavingWarehouse] = useState(false);
  const [warehouseSaveBanner, setWarehouseSaveBanner] = useState<string | null>(null);
  const [warehouseSaveError, setWarehouseSaveError] = useState<string | null>(null);

  // Official Goship Location Selector state (Tỉnh/TP -> Quận/Huyện -> Phường/Xã)
  const [goshipCities, setGoshipCities] = useState<GoshipLocationItem[]>([]);
  const [goshipDistricts, setGoshipDistricts] = useState<GoshipLocationItem[]>([]);
  const [goshipWards, setGoshipWards] = useState<GoshipLocationItem[]>([]);
  const [loadingGoshipLoc, setLoadingGoshipLoc] = useState(false);
  const [activeLocDropdown, setActiveLocDropdown] = useState<
    'city' | 'district' | 'ward' | null
  >(null);
  const [locSearchQuery, setLocSearchQuery] = useState('');

  const [parcelWeightInput, setParcelWeightInput] = useState('200');
  const [parcelLengthInput, setParcelLengthInput] = useState('10');
  const [parcelWidthInput, setParcelWidthInput] = useState('10');
  const [parcelHeightInput, setParcelHeightInput] = useState('8');
  const [quotingGoship, setQuotingGoship] = useState(false);
  const [goshipRates, setGoshipRates] = useState<GoshipRateOption[] | null>(null);
  const [quoteResolvedFrom, setQuoteResolvedFrom] = useState<{
    city: string;
    district: string;
    ward: string;
    street?: string;
  } | null>(null);
  const [quoteResolvedTo, setQuoteResolvedTo] = useState<{
    city: string;
    district: string;
    ward: string;
  } | null>(null);
  const [selectedRateId, setSelectedRateId] = useState<string>('');
  const [creatingGoship, setCreatingGoship] = useState(false);
  const [syncingGoshipForce, setSyncingGoshipForce] = useState(false);
  const [cancellingGoship, setCancellingGoship] = useState(false);
  const [confirmCancelWaybill, setConfirmCancelWaybill] = useState(false);
  const [canForceUnlinkWaybill, setCanForceUnlinkWaybill] = useState(false);
  const [goshipActionError, setGoshipActionError] = useState<string | null>(null);
  const [goshipCreatedBanner, setGoshipCreatedBanner] = useState<string | null>(null);

  const [selectedCarrier, setSelectedCarrier] = useState<string>(
    order?.shippingAddress?.shippingCarrier || 'SPX'
  );
  const [trackingInput, setTrackingInput] = useState<string>(
    order?.shippingAddress?.trackingCode || ''
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  // Product quick review state when order is Completed ('Hoàn thành')
  const [activeReviewItemId, setActiveReviewItemId] = useState<string | null>(null);
  const [itemRating, setItemRating] = useState<number>(5);
  const [itemSelectedTags, setItemSelectedTags] = useState<string[]>([]);
  const [itemComment, setItemComment] = useState<string>('');
  const [itemSubmitting, setItemSubmitting] = useState<boolean>(false);
  const [itemReviewError, setItemReviewError] = useState<string | null>(null);
  const [reviewedItemIds, setReviewedItemIds] = useState<Record<string, boolean>>({});

  // Section 1: Video Unboxing + Web Link (-25.000₫ Personal Voucher)
  const [videoRating, setVideoRating] = useState<number>(5);
  const [videoSelectedTags, setVideoSelectedTags] = useState<string[]>([]);
  const [videoComment, setVideoComment] = useState<string>('');
  const [videoPostUrl, setVideoPostUrl] = useState<string>('');
  const [videoProofImg, setVideoProofImg] = useState<string | null>(null);
  const [videoSubmitting, setVideoSubmitting] = useState<boolean>(false);
  const [videoSubmitted, setVideoSubmitted] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  // Section 2: Follow FB Fanpage + Public Share (-15.000₫ Personal Voucher)
  const [fbRating, setFbRating] = useState<number>(5);
  const [fbSelectedTags, setFbSelectedTags] = useState<string[]>([]);
  const [fbComment, setFbComment] = useState<string>('');
  const [fbPostUrl, setFbPostUrl] = useState<string>('');
  const [fbProofImg, setFbProofImg] = useState<string | null>(null);
  const [fbSubmitting, setFbSubmitting] = useState<boolean>(false);
  const [fbSubmitted, setFbSubmitted] = useState<boolean>(false);
  const [fbError, setFbError] = useState<string | null>(null);

  useEffect(() => {
    if (!order?.id || typeof window === 'undefined' || !window.localStorage) return;
    try {
      setVideoSubmitted(
        window.localStorage.getItem(`tcl_proof_video_${order.id}`) === '1'
      );
      setFbSubmitted(
        window.localStorage.getItem(`tcl_proof_fb_${order.id}`) === '1'
      );
      const savedRevItems = window.localStorage.getItem(
        `tcl_reviewed_items_${order.id}`
      );
      if (savedRevItems) {
        const parsed = JSON.parse(savedRevItems);
        if (parsed && typeof parsed === 'object') {
          setReviewedItemIds(parsed);
        }
      }
    } catch {
      // ignore
    }
  }, [order?.id]);

  useEffect(() => {
    if (order?.shippingAddress?.shippingCarrier) {
      setSelectedCarrier(order.shippingAddress.shippingCarrier);
    }
    if (order?.shippingAddress?.trackingCode !== undefined) {
      setTrackingInput(order.shippingAddress.trackingCode);
    }
    if (order?.shippingAddress?.craftingNote !== undefined) {
      setCraftingNoteInput(order.shippingAddress.craftingNote);
    }
  }, [
    order?.id,
    order?.shippingAddress?.shippingCarrier,
    order?.shippingAddress?.trackingCode,
    order?.shippingAddress?.craftingNote,
  ]);

  // If unauthenticated guest opens a direct `/orders/CUONLEN-...` link (e.g. from Gmail), fetch masked public view automatically!
  useEffect(() => {
    if (order || !id || guestLoadingOrder) return;
    let active = true;
    setGuestLoadingOrder(true);
    lookupPublicOrdersByPhoneOrCode(String(id))
      .then((res) => {
        if (!active) return;
        if (res.ok && res.orders.length > 0) {
          const exact = res.orders.find((o) => o.id === id) || res.orders[0];
          setGuestFetchedOrder(exact);
        }
      })
      .finally(() => {
        if (active) setGuestLoadingOrder(false);
      });
    return () => {
      active = false;
    };
  }, [id, Boolean(order)]);

  const refreshLiveSpxJourney = useCallback(
    async (forceRefresh = false) => {
      if (!order?.id) return;
      setLoadingCheckpoints(true);
      if (forceRefresh) {
        setSyncingGoshipForce(true);
        setGoshipActionError(null);
      }
      try {
        let resolvedTracking =
          syncedOrderPatch?.shippingAddress?.trackingCode ??
          order?.shippingAddress?.trackingCode ??
          '';
        let resolvedCarrier =
          syncedOrderPatch?.shippingAddress?.shippingCarrier ||
          order?.shippingAddress?.shippingCarrier ||
          'SPX';

        // 1. Auto-sync with Goship on server (pulls active SPX tracking code OR detects cancelled waybill to unlock!)
        if (order.status !== 'pending_payment' && order.status !== 'Đã hủy') {
          const syncRes = await syncActiveOrdersWithGoship([order.id], forceRefresh);
          if (syncRes.ok && syncRes.syncedOrders.length > 0) {
            const patch = syncRes.syncedOrders[0];
            if (patch) {
              if (patch.waybillReset) {
                setSyncedOrderPatch(null);
                setTrackingInput('');
                setLiveCheckpoints([]);
                resolvedTracking = '';
                setConfirmCancelWaybill(false);
                setCanForceUnlinkWaybill(false);
                setGoshipCreatedBanner(
                  '✅ Đã phát hiện vận đơn cũ bị huỷ trên Goship — Hệ thống đã tự gỡ mã & mở khoá để bạn chỉnh vị trí shop và tạo vận đơn mới!'
                );
                await refetchOrders();
                return;
              }

              setSyncedOrderPatch(patch);
              const nextTrack = patch.shippingAddress?.trackingCode ?? '';
              resolvedTracking = nextTrack;
              resolvedCarrier =
                patch.shippingAddress?.shippingCarrier || resolvedCarrier;
              if (
                patch.status ||
                patch.changed ||
                nextTrack !== (order.shippingAddress?.trackingCode ?? '')
              ) {
                await refetchOrders();
              } else if (forceRefresh) {
                setGoshipCreatedBanner(
                  nextTrack
                    ? `Goship vẫn ghi nhận mã ${nextTrack} đang hoạt động. Nếu bạn đã huỷ trực tiếp trên Goship, bấm "Huỷ / Gỡ mã" để mở khoá.`
                    : 'Đã đồng bộ lại với Goship.'
                );
              }
            }
          }
        }

        // 2. Fetch live station checkpoints from carrier if tracking code exists
        if (!resolvedTracking) {
          setLiveCheckpoints([]);
          return;
        }
        const res = await fetchLiveCarrierJourney(resolvedTracking, resolvedCarrier);
        setLiveCheckpoints(res.checkpoints);
      } finally {
        setLoadingCheckpoints(false);
        if (forceRefresh) setSyncingGoshipForce(false);
      }
    },
    [
      order?.id,
      order?.status,
      order?.shippingAddress?.trackingCode,
      order?.shippingAddress?.shippingCarrier,
      syncedOrderPatch?.shippingAddress?.trackingCode,
      syncedOrderPatch?.shippingAddress?.shippingCarrier,
      refetchOrders,
    ]
  );

  useEffect(() => {
    void refreshLiveSpxJourney(false);
  }, [refreshLiveSpxJourney]);

  useEffect(() => {
    let active = true;
    fetchPublicWarehouseOrigin().then((o) => {
      if (active && o) setPublicWarehouseOrigin(o);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    fetchAdminGoshipConfigStatus().then((cfg) => {
      setHasGoshipToken(cfg.hasGoshipToken);
      if (cfg.webhookUrl) setGoshipWebhookUrl(cfg.webhookUrl);
      if (cfg.warehouse) {
        setWarehouseDraft(cfg.warehouse);
        setPublicWarehouseOrigin({
          senderName: cfg.warehouse.senderName,
          fromCity: cfg.warehouse.fromCity,
          fromDistrict: cfg.warehouse.fromDistrict,
          fromWard: cfg.warehouse.fromWard,
        });
      }
    });
  }, [isAdmin]);

  if (!order) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.notFound}>
          {guestLoadingOrder ? (
            <>
              <ActivityIndicator size="large" color={COLORS.primary} />
              <Text style={[styles.notFoundText, { marginTop: 12 }]}>
                Đang tải hành trình đơn hàng...
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.notFoundText}>
                Không tìm thấy đơn hàng hoặc mã đơn chưa chính xác.
              </Text>
              <TouchableOpacity
                onPress={() => router.replace('/orders')}
                style={{
                  marginTop: 14,
                  backgroundColor: '#3D2B1F',
                  paddingHorizontal: 18,
                  paddingVertical: 10,
                  borderRadius: 12,
                }}>
                <Text style={{ color: '#FFFDF9', fontWeight: '800', fontSize: 13 }}>
                  🔍 Tra cứu bằng Số điện thoại
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const craftingSchedule = computeHandmadeCraftingSchedule(order);
  const isShippingStage =
    Boolean(order.shippingAddress?.trackingCode) ||
    order.status === 'Đang giao' ||
    order.status === 'Hoàn thành' ||
    order.shippingAddress?.craftingStage === 'handed_to_spx';

  const combinedJourneyEvents = (() => {
    if (liveCheckpoints.length > 0) {
      return liveCheckpoints;
    }
    const gsHist = order.shippingAddress?.goshipHistory || [];
    if (gsHist.length > 0) {
      return gsHist.map((h) => ({
        code: String(h.status),
        milestone: h.statusText,
        title: h.description || h.statusText,
        location: h.location || '',
        timestamp: h.timestamp,
      }));
    }
    if (isShippingStage) {
      const destArea = [
        order.shippingAddress?.ward,
        order.shippingAddress?.district,
        order.shippingAddress?.city,
      ]
        .filter(Boolean)
        .join(', ');
      const shippedTs =
        order.shippingAddress?.shippedAt ||
        order.shippingAddress?.craftingUpdatedAt ||
        order.createdAt;
      const warehouseLocText = publicWarehouseOrigin
        ? [publicWarehouseOrigin.fromDistrict, publicWarehouseOrigin.fromCity]
            .filter(Boolean)
            .join(', ')
        : 'TP. Hồ Chí Minh';
      if (order.status === 'Hoàn thành') {
        return [
          {
            code: '905',
            milestone: 'Giao hàng thành công',
            title: 'Giao hàng thành công — Khách hàng đã nhận kiện hàng',
            location: destArea,
            timestamp: new Date().toISOString(),
          },
          {
            code: '902',
            milestone: 'Đang vận chuyển',
            title: `Kiện hàng đã hoàn tất công đoạn đan (100%) & bàn giao cho ${
              order.shippingAddress?.shippingCarrier || 'SPX Express'
            }`,
            location: `Kho ${publicWarehouseOrigin?.senderName || 'Tiệm Cuộn Len'} — ${warehouseLocText}`,
            timestamp: shippedTs,
          },
        ];
      }
      return [
        {
          code: '902',
          milestone: 'Đang vận chuyển',
          title: `Đơn hàng đang trên đường giao — Đã bàn giao kiện hàng cho ${
            order.shippingAddress?.shippingCarrier || 'SPX Express'
          }`,
          location: destArea ? `Hướng giao tới: ${destArea}` : 'Bưu cục SPX Express',
          timestamp: shippedTs,
        },
        {
          code: '901',
          milestone: 'Đã đóng gói hoàn tất',
          title:
            'Xưởng Tiệm Cuộn Len đã hoàn thiện đan mẫu 100%, kiểm tra form & đóng hộp quà',
          location: `Xưởng ${publicWarehouseOrigin?.senderName || 'Tiệm Cuộn Len'} — ${warehouseLocText}`,
          timestamp: order.createdAt,
        },
      ];
    }
    return [];
  })();

  const handleAdminUpdateCrafting = async (stageKey: string) => {
    setSavingCraftStage(stageKey);
    const res = await updateAdminCraftingProgress({
      orderId: order.id,
      craftingStage: stageKey,
      craftingNote: craftingNoteInput.trim(),
    });
    setSavingCraftStage(null);
    if (res.ok) {
      setCraftSavedBanner(true);
      void refetchOrders();
      setTimeout(() => setCraftSavedBanner(false), 2600);
    } else {
      Alert.alert('Lỗi', res.error || 'Không cập nhật được tiến độ đan.');
    }
  };

  const handleOpenGoshipLocPicker = async (
    level: 'city' | 'district' | 'ward'
  ) => {
    if (activeLocDropdown === level) {
      setActiveLocDropdown(null);
      return;
    }
    setWarehouseSaveError(null);
    setLocSearchQuery('');
    setActiveLocDropdown(level);

    if (!hasGoshipToken) return;

    if (level === 'city') {
      if (goshipCities.length > 0) return;
      setLoadingGoshipLoc(true);
      const res = await fetchAdminGoshipLocations('cities');
      setLoadingGoshipLoc(false);
      if (res.ok) setGoshipCities(res.items);
      return;
    }

    if (level === 'district') {
      let cityCode = warehouseDraft.fromCityCode || '';
      if (!cityCode) {
        setLoadingGoshipLoc(true);
        const cRes =
          goshipCities.length > 0
            ? { ok: true, items: goshipCities }
            : await fetchAdminGoshipLocations('cities');
        if (cRes.ok) {
          if (goshipCities.length === 0) setGoshipCities(cRes.items);
          const norm = warehouseDraft.fromCity
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd');
          const matchC = cRes.items.find((c) => {
            const cn = c.name
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .replace(/đ/g, 'd');
            return cn === norm || cn.includes(norm) || norm.includes(cn);
          });
          if (matchC) {
            cityCode = matchC.id;
            setWarehouseDraft((p) => ({ ...p, fromCityCode: matchC.id }));
          }
        }
        setLoadingGoshipLoc(false);
      }
      if (!cityCode) {
        setWarehouseSaveError(
          'Vui lòng chọn Tỉnh / Thành phố trước để tải danh sách Quận / Huyện từ Goship.'
        );
        setActiveLocDropdown('city');
        return;
      }
      setLoadingGoshipLoc(true);
      const dRes = await fetchAdminGoshipLocations('districts', cityCode);
      setLoadingGoshipLoc(false);
      if (dRes.ok) setGoshipDistricts(dRes.items);
      return;
    }

    if (level === 'ward') {
      const distCode = warehouseDraft.fromDistrictCode || '';
      if (!distCode) {
        setWarehouseSaveError(
          'Vui lòng chọn Quận / Huyện từ danh sách trước để tải danh sách Phường / Xã chuẩn Goship.'
        );
        setActiveLocDropdown('district');
        return;
      }
      setLoadingGoshipLoc(true);
      const wRes = await fetchAdminGoshipLocations('wards', distCode);
      setLoadingGoshipLoc(false);
      if (wRes.ok) setGoshipWards(wRes.items);
    }
  };

  const handleSelectGoshipLocItem = (
    level: 'city' | 'district' | 'ward',
    item: GoshipLocationItem
  ) => {
    setActiveLocDropdown(null);
    setLocSearchQuery('');
    setWarehouseSaveError(null);
    setWarehouseSaveBanner(null);
    if (level === 'city') {
      setGoshipDistricts([]);
      setGoshipWards([]);
      setWarehouseDraft((p) => ({
        ...p,
        fromCity: item.name,
        fromCityCode: item.id,
        fromDistrict: '',
        fromDistrictCode: '',
        fromWard: '',
        fromWardCode: '',
      }));
    } else if (level === 'district') {
      setGoshipWards([]);
      setWarehouseDraft((p) => ({
        ...p,
        fromDistrict: item.name,
        fromDistrictCode: item.id,
        fromWard: '',
        fromWardCode: '',
      }));
    } else {
      setWarehouseDraft((p) => ({
        ...p,
        fromWard: item.name,
        fromWardCode: item.id,
      }));
    }
  };

  const handleSaveWarehouse = async () => {
    setWarehouseSaveError(null);
    setWarehouseSaveBanner(null);
    setSavingWarehouse(true);
    const res = await saveAdminGoshipWarehouse(warehouseDraft);
    setSavingWarehouse(false);
    if (res.ok) {
      const savedWh = res.warehouse || warehouseDraft;
      setWarehouseDraft(savedWh);
      setPublicWarehouseOrigin({
        senderName: savedWh.senderName,
        fromCity: savedWh.fromCity,
        fromDistrict: savedWh.fromDistrict,
        fromWard: savedWh.fromWard,
      });
      setGoshipRates(null);
      setQuoteResolvedFrom(null);
      setActiveLocDropdown(null);
      const verifiedNote = res.resolvedLocation
        ? ` (Khớp Goship: ${res.resolvedLocation.ward}, ${res.resolvedLocation.district}, ${res.resolvedLocation.city})`
        : '';
      setWarehouseSaveBanner(`✅ Đã lưu địa chỉ kho lấy hàng mới${verifiedNote}!`);
      setShowWarehouseEditor(false);
    } else {
      setWarehouseSaveError(res.error || 'Không thể lưu địa chỉ kho lấy hàng.');
    }
  };

  const getParsedParcelSpecs = () => {
    const weightGrams = Math.max(
      50,
      Math.min(20000, parseInt(parcelWeightInput, 10) || 200)
    );
    const lengthCm = Math.max(
      1,
      Math.min(150, parseInt(parcelLengthInput, 10) || 10)
    );
    const widthCm = Math.max(
      1,
      Math.min(150, parseInt(parcelWidthInput, 10) || 10)
    );
    const heightCm = Math.max(
      1,
      Math.min(150, parseInt(parcelHeightInput, 10) || 8)
    );
    const volumetricWeightGrams = Math.ceil((lengthCm * widthCm * heightCm) / 6);
    const billableWeightGrams = Math.max(weightGrams, volumetricWeightGrams);
    return {
      weightGrams,
      lengthCm,
      widthCm,
      heightCm,
      volumetricWeightGrams,
      billableWeightGrams,
    };
  };

  const handleQuoteGoshipSpx = async () => {
    setGoshipActionError(null);
    setGoshipCreatedBanner(null);
    setQuotingGoship(true);
    const { weightGrams, lengthCm, widthCm, heightCm } = getParsedParcelSpecs();
    const res = await quoteAdminGoshipRates(order.id, weightGrams, {
      lengthCm,
      widthCm,
      heightCm,
    });
    setQuotingGoship(false);
    if (!res.ok || !res.rates || res.rates.length === 0) {
      setGoshipActionError(
        res.error || 'Không lấy được biểu phí Goship cho địa chỉ này.'
      );
      return;
    }
    if (res.warehouse) setWarehouseDraft(res.warehouse);
    setQuoteResolvedFrom(res.resolvedFrom || null);
    setQuoteResolvedTo(res.resolvedTo || null);
    setGoshipRates(res.rates);
    const spxFirst = res.rates.find((r) => r.isSpx) || res.rates[0];
    if (spxFirst) setSelectedRateId(spxFirst.id);
  };

  const handleConfirmCreateGoshipSpx = async () => {
    if (!selectedRateId) return;
    setGoshipActionError(null);
    setCreatingGoship(true);
    const { weightGrams, lengthCm, widthCm, heightCm } = getParsedParcelSpecs();
    const res = await createAdminGoshipSpxShipment({
      orderId: order.id,
      rateId: selectedRateId,
      weightGrams,
      lengthCm,
      widthCm,
      heightCm,
    });
    setCreatingGoship(false);
    if (!res.ok) {
      setGoshipActionError(res.error || 'Không thể tạo vận đơn SPX.');
      return;
    }
    setGoshipRates(null);
    setQuoteResolvedFrom(null);
    setConfirmCancelWaybill(false);
    setCanForceUnlinkWaybill(false);
    if (res.trackingCode) setTrackingInput(res.trackingCode);
    if (res.shippingCarrier) setSelectedCarrier(res.shippingCarrier);
    setGoshipCreatedBanner(
      `🎉 Đã tạo vận đơn ${res.shippingCarrier || 'SPX'} thành công! Mã vận đơn: ${
        res.trackingCode
      } — Đã tự động gắn vào đơn khách & gửi Gmail thông báo!`
    );
    void refetchOrders();
  };

  const handleCancelOrUnlinkGoship = async (forceUnlink = false) => {
    if (!forceUnlink && !confirmCancelWaybill) {
      setConfirmCancelWaybill(true);
      setGoshipActionError(null);
      setTimeout(() => {
        setConfirmCancelWaybill(false);
      }, 6000);
      return;
    }

    setConfirmCancelWaybill(false);
    setGoshipActionError(null);
    setGoshipCreatedBanner(null);
    setCancellingGoship(true);
    const res = await cancelAdminGoshipShipment({
      orderId: order.id,
      forceUnlink,
    });
    setCancellingGoship(false);

    if (!res.ok) {
      setGoshipActionError(res.error || 'Không thể huỷ / gỡ vận đơn lúc này.');
      setCanForceUnlinkWaybill(Boolean(res.canForceUnlink));
      return;
    }

    setSyncedOrderPatch(null);
    setTrackingInput('');
    setLiveCheckpoints([]);
    setGoshipRates(null);
    setQuoteResolvedFrom(null);
    setCanForceUnlinkWaybill(false);
    setGoshipCreatedBanner(
      res.goshipDeleted
        ? '✅ Đã huỷ vận đơn trên Goship & mở khoá đơn hàng! Bạn hãy kiểm tra vị trí shop rồi tạo lại vận đơn mới nhé.'
        : res.goshipAlreadyCancelled
          ? '✅ Xác nhận vận đơn đã huỷ trên Goship — Đã gỡ mã cũ khỏi web & mở khoá để bạn tạo vận đơn mới!'
          : '✅ Đã gỡ mã vận đơn cũ khỏi web & mở khoá tạo đơn mới — Hãy kiểm tra địa chỉ kho lấy hàng trước khi lên đơn lại!'
    );
    await refetchOrders();
  };

  const nextStatus = ORDER_STATUS_NEXT[order.status];
  const stepIndex = getTimelineStepIndex(order.status);
  const codAmount = getCodCollectAmount(order);
  const fullAddress = getFullAddressString(order);
  const savedCarrier = order.shippingAddress?.shippingCarrier;
  const savedTracking = order.shippingAddress?.trackingCode;
  const trackingUrl = getCarrierTrackingUrl(
    savedCarrier || selectedCarrier,
    savedTracking || trackingInput
  );

  const handleCopy = async (text: string, key: string) => {
    await Clipboard.setStringAsync(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const handleSaveTracking = async (markAsShipping: boolean) => {
    const cleanCode = trackingInput.trim();
    if (!cleanCode && (savedTracking || order.shippingAddress?.goshipShipmentId)) {
      void handleCancelOrUnlinkGoship(false);
      return;
    }
    setSyncedOrderPatch(null);
    const nextStat: OrderStatus =
      markAsShipping && order.status !== 'Hoàn thành'
        ? 'Đang giao'
        : order.status;
    await updateOrderShipping(order.id, {
      status: nextStat,
      shippingCarrier: selectedCarrier,
      trackingCode: cleanCode,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handlePickProofScreenshot = async (
    target: 'video_unbox_25k' | 'fb_follow_share_15k'
  ) => {
    const setErr = target === 'video_unbox_25k' ? setVideoError : setFbError;
    const setImg =
      target === 'video_unbox_25k' ? setVideoProofImg : setFbProofImg;
    setErr(null);

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        const validation = await validateWebFileUpload(file);
        if (!validation.valid) {
          setErr(validation.error || 'Ảnh tải lên không hợp lệ.');
          return;
        }
        try {
          const compressed = await compressProofScreenshotWeb(file);
          const b64Check = validateBase64ImageUpload(compressed);
          if (!b64Check.valid) {
            setErr(b64Check.error || 'Định dạng ảnh không hợp lệ.');
            return;
          }
          setImg(compressed);
        } catch {
          setErr('Không thể xử lý ảnh minh chứng. Bạn thử chọn lại ảnh khác nhé.');
        }
      };
      input.click();
      return;
    }

    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.72,
        base64: true,
      });
      if (!res.canceled && res.assets?.[0]?.base64) {
        const mime = res.assets[0].mimeType || 'image/jpeg';
        const dataUri = `data:${mime};base64,${res.assets[0].base64}`;
        const check = validateBase64ImageUpload(dataUri);
        if (!check.valid) {
          setErr(check.error || 'Ảnh không hợp lệ.');
          return;
        }
        setImg(dataUri);
      }
    } catch {
      setErr('Không thể mở thư viện ảnh.');
    }
  };

  const handleSubmitMissionProof = async (
    missionType: 'video_unbox_25k' | 'fb_follow_share_15k'
  ) => {
    const isVideo = missionType === 'video_unbox_25k';
    const proofImg = isVideo ? videoProofImg : fbProofImg;
    const setImg = isVideo ? setVideoProofImg : setFbProofImg;
    const rating = isVideo ? videoRating : fbRating;
    const selectedTags = isVideo ? videoSelectedTags : fbSelectedTags;
    const rawComment = isVideo ? videoComment : fbComment;
    const postUrl = (isVideo ? videoPostUrl : fbPostUrl).trim();
    const setErr = isVideo ? setVideoError : setFbError;
    const setBusy = isVideo ? setVideoSubmitting : setFbSubmitting;
    const setDone = isVideo ? setVideoSubmitted : setFbSubmitted;

    if (!proofImg) {
      setErr(
        isVideo
          ? 'Vui lòng đính kèm ảnh chụp màn hình Story/Bài đăng (Facebook, Instagram hoặc TikTok) có gắn link web tiemcuonlen.shop nhé!'
          : 'Vui lòng đính kèm ảnh chụp màn hình đã Follow Fanpage & Chia sẻ bài công khai nhé!'
      );
      return;
    }

    setErr(null);
    setBusy(true);

    try {
      // Upload screenshot to Cloudflare R2 (`media.tiemcuonlen.shop`) so zero Base64 strings enter Supabase `addresses`
      let finalProofUrl = proofImg;
      if (proofImg.startsWith('data:image/')) {
        const up = await uploadImageToCloudMedia(proofImg, 'voucher_proof', {
          orderId: order.id,
        });
        if (!up.success || !up.url) {
          setErr(
            up.error ||
              'Chưa tải được ảnh minh chứng lên hệ thống. Bạn vui lòng đăng nhập tài khoản và bấm gửi lại nhé!'
          );
          return;
        }
        finalProofUrl = up.url;
        setImg(finalProofUrl);
      }

      const combinedReview =
        [selectedTags.join(', '), rawComment.trim()].filter(Boolean).join(' — ') ||
        'Sản phẩm đan móc tỉ mỉ, rất xinh và ưng ý ạ!';

      const reviewerName =
        order.shippingAddress?.fullName || user?.name || 'Khách đã mua';
      const reviewerEmail =
        order.shippingAddress?.email || user?.email || undefined;

      // 1. Publish review to Shop & ALL unique base products in this order
      addShopReview({
        id: `shop_rev_${Date.now()}`,
        userId: reviewerEmail || order.userId || 'customer',
        userName: reviewerName,
        rating,
        comment: combinedReview,
        date: new Date().toISOString(),
      });
      const targetBaseIds = new Set<string>();
      for (const ordIt of order.items) {
        const bId = String(
          ordIt.product.baseProductId || ordIt.product.id || ''
        )
          .split('__')[0]
          .trim();
        if (bId && !bId.startsWith('combo_')) targetBaseIds.add(bId);
        const s1 = String(ordIt.product.comboSlot1Id || '')
          .split('__')[0]
          .trim();
        const s2 = String(ordIt.product.comboSlot2Id || '')
          .split('__')[0]
          .trim();
        if (s1) targetBaseIds.add(s1);
        if (s2) targetBaseIds.add(s2);
      }
      let revSeq = 0;
      for (const bId of targetBaseIds) {
        revSeq += 1;
        addReview(bId, {
          id: `rev_${order.id}_${bId}_${revSeq}`,
          userId: reviewerEmail || order.userId || 'customer',
          userName: reviewerName,
          rating,
          comment: combinedReview,
          date: new Date().toISOString(),
        });
      }

      // 2. Dispatch structured proof + R2 CDN screenshot URL directly into Live Chat so Admin approves & sends 1-to-1 voucher in Chat!
      const chatSummary = isVideo
        ? `🎬 [Mục 1 — Nhận Gói Quà 60.000₫ (Voucher -25k + Tặng 1 SP 35k)] Mình gửi ảnh màn hình đăng Video/Story khui hàng kèm tên & link web cho đơn #${order.id.slice(
            -8
          )}${postUrl ? ` (${postUrl})` : ''}. Shop kiểm tra và gửi mã quà 60k giúp mình nhé!`
        : `🎁 [Mục 2 — Nhận Voucher -15.000₫] Mình gửi ảnh màn hình Follow Fanpage FB + Share bài công khai cho đơn #${order.id.slice(
            -8
          )}${postUrl ? ` (${postUrl})` : ''}. Shop kiểm tra và gửi mã riêng -15.000₫ giúp mình nhé!`;

      sendMessage(chatSummary, null, undefined, {
        voucherProof: {
          missionType,
          orderId: order.id,
          userId: user?.id || order.userId,
          customerEmail: reviewerEmail,
          customerName: reviewerName,
          rating,
          reviewText: combinedReview.slice(0, 220),
          postUrl: postUrl || undefined,
          proofImage: finalProofUrl,
        },
      });

      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(
            isVideo
              ? `tcl_proof_video_${order.id}`
              : `tcl_proof_fb_${order.id}`,
            '1'
          );
        }
      } catch {
        // ignore
      }

      setDone(true);
      openChat();
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          {/* Header */}
          <View style={[styles.header, isMobile && styles.headerMobile]}>
            <TouchableOpacity
              onPress={() => {
                if (router.canGoBack()) router.back();
                else router.replace('/orders');
              }}
              style={styles.backBtn}>
              <ChevronLeft size={22} color={COLORS.darkText} />
            </TouchableOpacity>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Chi tiết đơn #{order.id.slice(-8)}
            </Text>
            <View style={{ width: 38 }} />
          </View>

          {/* 1. Status & Quick Action Bar */}
          <View style={[styles.section, isMobile && styles.sectionMobile]}>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: getOrderStatusColor(order.status) + '20' },
                ]}>
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: getOrderStatusColor(order.status) },
                  ]}
                />
                <Text
                  style={[
                    styles.statusText,
                    { color: getOrderStatusColor(order.status) },
                  ]}>
                  {getOrderStatusLabel(order.status)}
                </Text>
              </View>

              <View style={styles.statusActionsWrap}>
                {order.status === 'pending_payment' && !isAdmin && (
                  <TouchableOpacity
                    style={styles.payNowBtn}
                    onPress={() => router.push(`/payment/${order.id}`)}>
                    <QrCode size={15} color="#FAF5EE" />
                    <Text style={styles.payNowText}>Quét mã QR thanh toán</Text>
                  </TouchableOpacity>
                )}
                {!isAdmin && !order.isMaskedGuestView && order.status === 'Đang giao' && (
                  <TouchableOpacity
                    style={styles.updateStatusBtn}
                    onPress={() => {
                      setSyncedOrderPatch(null);
                      void updateOrderStatus(order.id, 'Hoàn thành').then(() => {
                        void refreshProductStats(true);
                      });
                    }}>
                    <Text style={styles.updateStatusText}>
                      ✅ Đã nhận được hàng
                    </Text>
                  </TouchableOpacity>
                )}
                {isAdmin && nextStatus && (
                  <TouchableOpacity
                    style={styles.updateStatusBtn}
                    onPress={() => {
                      setSyncedOrderPatch(null);
                      void updateOrderStatus(order.id, nextStatus).then(() => {
                        void refreshProductStats(true);
                      });
                    }}>
                    <Text style={styles.updateStatusText}>
                      {order.status === 'pending_payment'
                        ? 'Xác nhận tiền đã về (Duyệt tay)'
                        : `Chuyển: ${getOrderStatusLabel(nextStatus)}`}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
              </View>

              {order.status === 'pending_payment' && (
              <View
                style={{
                  marginTop: 10,
                  backgroundColor: '#FEF2F2',
                  borderWidth: 1.5,
                  borderColor: '#EF4444',
                  borderRadius: 12,
                  padding: 11,
                  gap: 4,
                }}>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '900',
                    color: '#991B1B',
                  }}>
                  {isAdmin
                    ? '⛔ ĐƠN CHƯA THANH TOÁN (Khách mở trang QR nhưng chưa chuyển khoản!)'
                    : '⏳ ĐƠN HÀNG CHƯA ĐƯỢC ĐẶT THÀNH CÔNG — CHỜ QUÉT MÃ QR'}
                </Text>
                <Text
                  style={{
                    fontSize: 12,
                    color: '#7F1D1D',
                    lineHeight: 17,
                    fontWeight: '600',
                  }}>
                  {isAdmin
                    ? `SePay chưa ghi nhận giao dịch chuyển khoản ${formatVND(
                        order.total
                      )} cho mã đơn này. Bạn tuyệt đối CHƯA đan len hoặc tạo đơn ship lúc này (khi khách chuyển tiền thật, SePay sẽ tự động đổi trạng thái sang "Đang xử lý" và gửi Gmail báo bạn).`
                    : `Bạn cần hoàn tất quét mã QR chuyển khoản ${formatVND(
                        order.total
                      )} để hệ thống xác nhận đơn và Tiệm bắt đầu đan mẫu cho bạn nhé!`}
                </Text>
              </View>
              )}

              {/* 5-Step Visual Order, Delivery & Review Timeline */}
              {order.status !== 'Đã hủy' && order.status !== 'pending_payment' && (
              <View style={styles.timelineBox}>
                {TIMELINE_STEPS.map((st, idx) => {
                  const effectiveStepIdx =
                    order.status === 'Hoàn thành' &&
                    (activeCompletedTab === 'review' || videoSubmitted || fbSubmitted)
                      ? 4
                      : stepIndex;
                  const isDone = idx <= effectiveStepIdx;
                  const isCurrent = idx === effectiveStepIdx;
                  const isInteractiveStep =
                    order.status === 'Hoàn thành' &&
                    !order.isMaskedGuestView &&
                    (idx === 3 || idx === 4);

                  return (
                    <TouchableOpacity
                      key={st.key}
                      disabled={!isInteractiveStep}
                      activeOpacity={0.75}
                      onPress={() => {
                        if (idx === 3) setActiveCompletedTab('detail');
                        if (idx === 4) setActiveCompletedTab('review');
                      }}
                      style={styles.timelineStepRow}>
                      <View style={styles.timelineIndicatorCol}>
                        <View
                          style={[
                            styles.timelineDot,
                            isDone && styles.timelineDotDone,
                            isCurrent && styles.timelineDotCurrent,
                            idx === 4 &&
                              order.status === 'Hoàn thành' &&
                              !isDone && {
                                borderColor: '#EE4D2D',
                                backgroundColor: '#FFF1EE',
                              },
                          ]}>
                          {isDone ? (
                            <Check size={11} color="#FFFDF9" strokeWidth={3} />
                          ) : idx === 4 ? (
                            <Gift
                              size={11}
                              color={
                                order.status === 'Hoàn thành'
                                  ? '#EE4D2D'
                                  : '#A08679'
                              }
                            />
                          ) : (
                            <Clock size={11} color="#A08679" />
                          )}
                        </View>
                        {idx < TIMELINE_STEPS.length - 1 && (
                          <View
                            style={[
                              styles.timelineConnector,
                              idx < effectiveStepIdx &&
                                styles.timelineConnectorDone,
                            ]}
                          />
                        )}
                      </View>
                      <View style={styles.timelineTextCol}>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            flexWrap: 'wrap',
                          }}>
                          <Text
                            style={[
                              styles.timelineTitle,
                              isDone && styles.timelineTitleDone,
                              isCurrent && styles.timelineTitleCurrent,
                              idx === 4 &&
                                order.status === 'Hoàn thành' &&
                                !isDone && {
                                  color: '#EE4D2D',
                                  fontWeight: '800',
                                },
                            ]}>
                            {st.title}
                          </Text>
                          {idx === 4 &&
                            order.status === 'Hoàn thành' &&
                            !order.isMaskedGuestView && (
                              <View
                                style={{
                                  backgroundColor:
                                    activeCompletedTab === 'review'
                                      ? '#EE4D2D'
                                      : '#FFF1EE',
                                  borderWidth: 1,
                                  borderColor: '#FFCCC2',
                                  paddingHorizontal: 7,
                                  paddingVertical: 1.5,
                                  borderRadius: 6,
                                }}>
                                <Text
                                  style={{
                                    fontSize: 10,
                                    fontWeight: '800',
                                    color:
                                      activeCompletedTab === 'review'
                                        ? '#FFFFFF'
                                        : '#EE4D2D',
                                  }}>
                                  {activeCompletedTab === 'review'
                                    ? 'Đang mở'
                                    : 'Chạm để mở ›'}
                                </Text>
                              </View>
                            )}
                        </View>
                        <Text style={styles.timelineDesc}>
                          {idx === 2 && savedTracking
                            ? `${savedCarrier || 'Đơn vị ship'} • Mã vận đơn: ${savedTracking}`
                            : st.desc}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Dedicated Switcher between "Hoàn thành" and "Đánh giá" when order is completed */}
            {order.status === 'Hoàn thành' && !order.isMaskedGuestView && (
              <View
                style={{
                  marginTop: 12,
                  flexDirection: 'row',
                  backgroundColor: '#F1F5F9',
                  borderRadius: 11,
                  padding: 3,
                  gap: 4,
                }}>
                <TouchableOpacity
                  onPress={() => setActiveCompletedTab('detail')}
                  activeOpacity={0.85}
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    borderRadius: 9,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor:
                      activeCompletedTab === 'detail'
                        ? '#FFFFFF'
                        : 'transparent',
                  }}>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color:
                        activeCompletedTab === 'detail'
                          ? '#0F172A'
                          : '#64748B',
                    }}
                    numberOfLines={1}>
                    Hoàn thành
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setActiveCompletedTab('review')}
                  activeOpacity={0.85}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    gap: 5,
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    borderRadius: 9,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor:
                      activeCompletedTab === 'review'
                        ? '#EE4D2D'
                        : 'transparent',
                  }}>
                  <Gift
                    size={13}
                    color={
                      activeCompletedTab === 'review' ? '#FFFFFF' : '#EE4D2D'
                    }
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color:
                        activeCompletedTab === 'review'
                          ? '#FFFFFF'
                          : '#EE4D2D',
                    }}
                    numberOfLines={1}>
                    Đánh giá
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* 2. Unified Ordered Items & Payment Summary (Immediately scannable below Timeline!) */}
          {(order.status !== 'Hoàn thành' ||
            order.isMaskedGuestView ||
            activeCompletedTab === 'detail') && (
          <View style={[styles.section, isMobile && styles.sectionMobile]}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 8,
              }}>
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: '800',
                  color: '#3D2B1F',
                }}>
                Sản phẩm trong đơn ({order.items.reduce((s, i) => s + i.quantity, 0)} món)
              </Text>
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: '600',
                  color: '#8A7363',
                }}>
                {new Date(order.createdAt).toLocaleDateString('vi-VN', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
            </View>

            {order.items.map((item) => {
              const baseId = String(
                item.product.baseProductId || item.product.id || ''
              ).split('__')[0];
              const liveCatalogProd = products.find((p) => p.id === baseId);
              const resolvedThumb =
                item.product.image || liveCatalogProd?.image || null;

              return (
                <View key={item.product.id} style={styles.itemBlockWrap}>
                  <View style={styles.itemRow}>
                    <TouchableOpacity
                      style={styles.itemIcon}
                      onPress={() => router.push(`/product/${baseId}`)}>
                      {resolvedThumb ? (
                        <Image
                          source={
                            typeof resolvedThumb === 'string'
                              ? { uri: resolvedThumb }
                              : (resolvedThumb as any)
                          }
                          style={styles.itemProductImage}
                          resizeMode="cover"
                        />
                      ) : (
                        <Package size={20} color={COLORS.primary} />
                      )}
                    </TouchableOpacity>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName} numberOfLines={2}>
                        {item.product.name}
                      </Text>
                      <Text style={styles.itemMeta}>
                        SL: {item.quantity} × {formatVND(item.price)}
                      </Text>
                      {Boolean(item.product.giftCardNote) && (
                        <View
                          style={{
                            marginTop: 5,
                            backgroundColor: '#FAF5EE',
                            borderWidth: 1,
                            borderColor: '#EADFD2',
                            borderRadius: 8,
                            paddingHorizontal: 8,
                            paddingVertical: 5,
                          }}>
                          <Text
                            style={{
                              fontSize: 11.5,
                              color: '#5C4033',
                              fontWeight: '600',
                            }}>
                            Lời nhắn thiệp: &ldquo;{item.product.giftCardNote}&rdquo;
                          </Text>
                        </View>
                      )}
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <Text style={styles.itemTotal}>
                        {formatVND(item.price * item.quantity)}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}

            {order.shippingAddress?.bonusGiftProductName ? (
              <View
                style={{
                  marginTop: 8,
                  backgroundColor: '#FFF5F2',
                  borderWidth: 1,
                  borderColor: '#FFD6CC',
                  borderRadius: 10,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}>
                <Text
                  style={{
                    flex: 1,
                    fontSize: 12,
                    fontWeight: '700',
                    color: '#C2410C',
                  }}>
                  Quà tặng kèm ({order.shippingAddress.promoCode || 'Ưu đãi'}): +01 {order.shippingAddress.bonusGiftProductName}
                </Text>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#15803D' }}>
                  0₫
                </Text>
              </View>
            ) : null}

            <View style={[styles.totalDivider, { marginTop: 12 }]} />

            <View style={{ gap: 5 }}>
              <View style={styles.metaLineRow}>
                <Text style={styles.sectionTitle}>Thanh toán</Text>
                <Text style={styles.sectionValue}>{order.paymentMethod}</Text>
              </View>
              {order.shippingAddress?.promoCode &&
                Number(order.shippingAddress?.discountAmount) > 0 && (
                  <View style={styles.metaLineRow}>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: '#15803D', fontWeight: '700' },
                      ]}>
                      Mã giảm giá ({order.shippingAddress.promoCode})
                    </Text>
                    <Text
                      style={[
                        styles.sectionValue,
                        { color: '#15803D', fontWeight: '800' },
                      ]}>
                      -{formatVND(Number(order.shippingAddress.discountAmount))}
                    </Text>
                  </View>
                )}
              {order.shippingAddress?.shippingFee !== undefined && (
                <View style={styles.metaLineRow}>
                  <Text style={styles.sectionTitle}>Phí vận chuyển</Text>
                  <Text style={styles.sectionValue}>
                    {order.shippingAddress.shippingFee === 0
                      ? 'Miễn phí (0₫)'
                      : formatVND(order.shippingAddress.shippingFee)}
                  </Text>
                </View>
              )}
              <View style={[styles.totalRow, { marginTop: 4 }]}>
                <Text style={styles.totalLabel}>Tổng thanh toán</Text>
                <Text style={styles.totalValue}>{formatVND(order.total)}</Text>
              </View>
            </View>
          </View>
          )}

          {/* 3. Role-Adaptive Shipping & Waybill Section (Hidden when viewing the dedicated "Đánh giá" tab) */}
          {(order.status !== 'Hoàn thành' ||
            order.isMaskedGuestView ||
            activeCompletedTab === 'detail') && (
          <View style={[styles.section, isMobile && styles.sectionMobile]}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionHeaderLeft}>
                <Truck size={17} color="#3D2B1F" />
                <Text style={styles.sectionHeaderMainTitle}>
                  {isAdmin ? 'Giao hàng & Vận đơn' : 'Thông tin vận chuyển'}
                </Text>
              </View>
              {order.shippingAddress?.shippingMethod ? (
                <View style={styles.methodPill}>
                  <Text style={styles.methodPillText} numberOfLines={1}>
                    {order.shippingAddress.shippingMethod}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Clean Compact Recipient Info + COD Badge */}
            <View
              style={{
                backgroundColor: '#FAF7F2',
                borderWidth: 1,
                borderColor: '#ECE3D6',
                borderRadius: 12,
                padding: 12,
                gap: 8,
              }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 6,
                }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 6,
                    flex: 1,
                    minWidth: 150,
                  }}>
                  <UserIcon size={14} color="#6E5239" />
                  <Text style={styles.recipientName}>
                    {order.shippingAddress?.fullName || 'Khách hàng'}
                  </Text>
                  {isAdmin && (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        backgroundColor:
                          order.shippingAddress?.isVerifiedAccount ||
                          order.shippingAddress?.email
                            ? '#ECFDF5'
                            : '#FFFBEB',
                        borderWidth: 1,
                        borderColor:
                          order.shippingAddress?.isVerifiedAccount ||
                          order.shippingAddress?.email
                            ? '#A7F3D0'
                            : '#FDE68A',
                        borderRadius: 999,
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                      }}>
                      <ShieldCheck
                        size={11}
                        color={
                          order.shippingAddress?.isVerifiedAccount ||
                          order.shippingAddress?.email
                            ? '#15803D'
                            : '#B45309'
                        }
                      />
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontWeight: '700',
                          color:
                            order.shippingAddress?.isVerifiedAccount ||
                            order.shippingAddress?.email
                              ? '#166534'
                              : '#92400E',
                        }}>
                        {order.shippingAddress?.isVerifiedAccount ||
                        order.shippingAddress?.email
                          ? 'Đã xác thực'
                          : 'Khách vãng lai'}
                      </Text>
                    </View>
                  )}
                </View>

                {isAdmin && (
                  <View
                    style={{
                      backgroundColor:
                        order.status === 'pending_payment'
                          ? '#FEF2F2'
                          : codAmount > 0
                            ? '#FFFFFF'
                            : '#ECFDF5',
                      borderWidth: 1,
                      borderColor:
                        order.status === 'pending_payment'
                          ? '#FCA5A5'
                          : codAmount > 0
                            ? '#DFD3C3'
                            : '#A7F3D0',
                      borderRadius: 8,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                    }}>
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '800',
                        color:
                          order.status === 'pending_payment'
                            ? '#B91C1C'
                            : codAmount > 0
                              ? '#3D2B1F'
                              : '#166534',
                      }}>
                      {order.status === 'pending_payment'
                        ? `Chưa chuyển khoản (${formatVND(order.total)})`
                        : codAmount > 0
                          ? `Thu COD: ${formatVND(codAmount)}`
                          : 'Đã chuyển khoản (COD 0₫)'}
                    </Text>
                  </View>
                )}
              </View>

              {order.shippingAddress?.phone ? (
                <View style={styles.recipientRowBetween}>
                  <View style={styles.recipientRow}>
                    <Phone size={13.5} color="#7A6555" />
                    <Text style={styles.recipientSub}>
                      {order.shippingAddress.phone}
                    </Text>
                    {isAdmin && order.shippingAddress?.email ? (
                      <Text
                        style={{ fontSize: 11.5, color: '#8A7363' }}
                        numberOfLines={1}>
                        • {order.shippingAddress.email}
                      </Text>
                    ) : null}
                  </View>
                  {isAdmin && (
                    <TouchableOpacity
                      style={styles.miniCopyBtn}
                      onPress={() =>
                        handleCopy(order.shippingAddress.phone, 'phone')
                      }>
                      {copiedKey === 'phone' ? (
                        <Check size={12} color="#15803D" />
                      ) : (
                        <Copy size={12} color="#5C4332" />
                      )}
                      <Text style={styles.miniCopyText}>
                        {copiedKey === 'phone' ? 'Đã chép' : 'Chép SĐT'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : null}

              <View style={styles.recipientRowBetween}>
                <View style={[styles.recipientRow, { flex: 1, minWidth: 0 }]}>
                  <MapPin size={13.5} color="#7A6555" style={{ marginTop: 2 }} />
                  <Text style={[styles.recipientSub, { flex: 1 }]}>
                    {fullAddress}
                  </Text>
                </View>
                {isAdmin && (
                  <TouchableOpacity
                    style={styles.miniCopyBtn}
                    onPress={() => handleCopy(fullAddress, 'addr')}>
                    {copiedKey === 'addr' ? (
                      <Check size={12} color="#15803D" />
                    ) : (
                      <Copy size={12} color="#5C4332" />
                    )}
                    <Text style={styles.miniCopyText}>
                      {copiedKey === 'addr' ? 'Đã chép' : 'Chép ĐC'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* CLIENT VIEW: Live SPX Checkpoints OR Reassuring 5–6 Day Handmade Crafting Progress */}
            {!isAdmin && (
              <View style={styles.clientTrackingWrap}>
                {order.isMaskedGuestView && (
                  <View
                    style={{
                      backgroundColor: '#FAF6F0',
                      borderWidth: 1,
                      borderColor: '#E5D5C3',
                      borderRadius: 11,
                      paddingHorizontal: 11,
                      paddingVertical: 8,
                      marginBottom: 8,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}>
                    <Text
                      style={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: 11.5,
                        color: '#5C4332',
                        fontWeight: '600',
                        lineHeight: 16,
                      }}
                      numberOfLines={2}>
                      🔒 Chế độ tra cứu nhanh (đã ẩn số nhà). Đăng nhập để xem đầy đủ & nhận ưu đãi.
                    </Text>
                    <TouchableOpacity
                      onPress={() =>
                        router.push({
                          pathname: '/login',
                          params: { redirect: `/orders/${order.id}` },
                        })
                      }
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        backgroundColor: '#3D2B1F',
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 999,
                      }}>
                      <LogIn size={12} color="#FFFDF9" />
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '800',
                          color: '#FFFDF9',
                        }}>
                        Đăng nhập
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {isShippingStage ? (
                  <View style={{ gap: 10 }}>
                    {/* Unified Clean Shopee-Style Route Map & Waybill Card */}
                    <ShopeeDeliveryRouteMap
                      order={order}
                      checkpoints={combinedJourneyEvents}
                      loadingCheckpoints={loadingCheckpoints}
                      onRefresh={() => void refreshLiveSpxJourney(true)}
                      onCopyTracking={(code) => handleCopy(code, 'track_code')}
                      copiedTracking={copiedKey === 'track_code'}
                      warehouseOrigin={publicWarehouseOrigin}
                    />

                    {/* Clean Vertical Station Timeline (Full-Width Text, Zero Column Squishing) */}
                    {combinedJourneyEvents.length > 0 ? (
                      <View
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderRadius: 14,
                          padding: 13,
                          borderWidth: 1,
                          borderColor: '#E2E8F0',
                          gap: 12,
                        }}>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}>
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '800',
                              color: '#1E293B',
                            }}>
                            Hành trình bưu cục
                          </Text>
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '700',
                              color: '#64748B',
                            }}>
                            {combinedJourneyEvents.length} cập nhật
                          </Text>
                        </View>

                        {combinedJourneyEvents.slice(0, 12).map((cp, idx) => {
                          const isLatest = idx === 0;
                          const isLast =
                            idx === Math.min(combinedJourneyEvents.length, 12) - 1;
                          return (
                            <View
                              key={`${cp.timestamp}_${idx}`}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'stretch',
                                gap: 10,
                              }}>
                              {/* Left Timeline Dot & Vertical Line */}
                              <View style={{ alignItems: 'center', width: 14 }}>
                                <View
                                  style={{
                                    width: isLatest ? 11 : 8,
                                    height: isLatest ? 11 : 8,
                                    borderRadius: 6,
                                    marginTop: 4,
                                    backgroundColor: isLatest
                                      ? '#16A34A'
                                      : '#CBD5E1',
                                  }}
                                />
                                {!isLast && (
                                  <View
                                    style={{
                                      width: 1.5,
                                      flex: 1,
                                      minHeight: 20,
                                      backgroundColor: '#E2E8F0',
                                      marginTop: 4,
                                    }}
                                  />
                                )}
                              </View>

                              {/* Right Full-Width Content Column */}
                              <View
                                style={{
                                  flex: 1,
                                  minWidth: 0,
                                  paddingBottom: isLast ? 0 : 4,
                                }}>
                                <View
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    gap: 6,
                                  }}>
                                  {isLatest && (
                                    <View
                                      style={{
                                        backgroundColor: '#DCFCE7',
                                        borderWidth: 1,
                                        borderColor: '#86EFAC',
                                        paddingHorizontal: 6,
                                        paddingVertical: 1,
                                        borderRadius: 5,
                                      }}>
                                      <Text
                                        style={{
                                          fontSize: 9.5,
                                          fontWeight: '800',
                                          color: '#15803D',
                                        }}>
                                        Mới nhất
                                      </Text>
                                    </View>
                                  )}
                                  <Text
                                    style={{
                                      fontSize: 11,
                                      fontWeight: '600',
                                      color: '#64748B',
                                    }}>
                                    {new Date(cp.timestamp).toLocaleString(
                                      'vi-VN',
                                      {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                        day: '2-digit',
                                        month: '2-digit',
                                        year: 'numeric',
                                      }
                                    )}
                                  </Text>
                                  {cp.location ? (
                                    <Text
                                      style={{
                                        fontSize: 11,
                                        color: '#15803D',
                                        fontWeight: '700',
                                      }}
                                      numberOfLines={1}>
                                      • {cp.location}
                                    </Text>
                                  ) : null}
                                </View>

                                <Text
                                  style={{
                                    fontSize: 13,
                                    fontWeight: isLatest ? '700' : '500',
                                    color: isLatest ? '#0F172A' : '#475569',
                                    lineHeight: 18,
                                    marginTop: 3,
                                  }}>
                                  {cp.title}
                                </Text>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    ) : null}

                    {trackingUrl && savedTracking ? (
                      <TouchableOpacity
                        style={styles.openTrackingBtn}
                        onPress={() => Linking.openURL(trackingUrl)}
                        activeOpacity={0.85}>
                        <Truck size={15} color="#FFFDF9" />
                        <Text style={styles.openTrackingBtnText}>
                          Tra cứu trên trang {savedCarrier || 'SPX.vn'}
                        </Text>
                        <ExternalLink size={13} color="#FFFDF9" />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : order.status === 'pending_payment' ? (
                  <View
                    style={{
                      backgroundColor: '#FEF2F2',
                      borderWidth: 1.5,
                      borderColor: '#FECACA',
                      borderRadius: 14,
                      padding: 13,
                      gap: 8,
                    }}>
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '900',
                        color: '#991B1B',
                      }}>
                      ⏳ Đang chờ bạn quét mã QR thanh toán ({formatVND(order.total)})
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        color: '#7F1D1D',
                        lineHeight: 17,
                      }}>
                      Đơn hàng chưa được kích hoạt vì hệ thống chưa nhận được chuyển khoản. Ngay sau khi bạn quét QR thành công, hệ thống SePay sẽ tự động xác nhận trong vài giây để Tiệm bắt đầu đan mẫu cho bạn!
                    </Text>
                    <TouchableOpacity
                      onPress={() => router.push(`/payment/${order.id}`)}
                      activeOpacity={0.85}
                      style={{
                        alignSelf: 'flex-start',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: '#B91C1C',
                        paddingHorizontal: 14,
                        paddingVertical: 9,
                        borderRadius: 10,
                      }}>
                      <QrCode size={15} color="#FFFFFF" />
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '900',
                          color: '#FFFFFF',
                        }}>
                        Mở mã QR thanh toán ngay
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                <View
                  style={{
                    backgroundColor: '#FFFDF7',
                    borderWidth: 1.5,
                    borderColor: '#FDE68A',
                    borderRadius: 14,
                    padding: 13,
                    gap: 8,
                  }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 6,
                      }}>
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '900',
                          color: '#92400E',
                          flex: 1,
                        }}>
                        🧶 Tiến độ xưởng đan thủ công (Hàng Order 5–6 ngày)
                      </Text>
                      <View
                        style={{
                          backgroundColor: '#FEF3C7',
                          paddingHorizontal: 9,
                          paddingVertical: 3,
                          borderRadius: 999,
                        }}>
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '900',
                            color: '#B45309',
                          }}>
                          Hoàn thiện ~{craftingSchedule.progressPct}%
                        </Text>
                      </View>
                    </View>

                    {/* Visual Progress Bar */}
                    <View
                      style={{
                        height: 7,
                        backgroundColor: '#FDE68A',
                        borderRadius: 999,
                        overflow: 'hidden',
                      }}>
                      <View
                        style={{
                          width: `${craftingSchedule.progressPct}%` as any,
                          height: '100%',
                          backgroundColor: '#D97706',
                          borderRadius: 999,
                        }}
                      />
                    </View>

                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '800',
                        color: '#3D2B1F',
                      }}>
                      {craftingSchedule.activeStageTitle}
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        color: '#5C4332',
                        lineHeight: 17,
                      }}>
                      {craftingSchedule.activeStageDesc}
                    </Text>

                    {craftingSchedule.customNote ? (
                      <View
                        style={{
                          backgroundColor: '#ECFDF5',
                          borderWidth: 1,
                          borderColor: '#A7F3D0',
                          borderRadius: 9,
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                        }}>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: '#065F46',
                          }}>
                          💌 Cập nhật từ Tiệm: &ldquo;{craftingSchedule.customNote}&rdquo;
                        </Text>
                      </View>
                    ) : null}

                    <View
                      style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: 8,
                        paddingTop: 4,
                        borderTopWidth: 1,
                        borderTopColor: '#F3E8D8',
                      }}>
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '800',
                          color: '#78350F',
                        }}>
                        📅 Dự kiến bàn giao SPX Express:{' '}
                        <Text style={{ color: '#B45309' }}>
                          {craftingSchedule.expectedShipWindowText}
                        </Text>{' '}
                        • Dự kiến giao tới bạn:{' '}
                        <Text style={{ color: '#15803D' }}>
                          {craftingSchedule.expectedDeliveryWindowText}
                        </Text>
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontSize: 11,
                        color: '#7A6555',
                        lineHeight: 16,
                      }}>
                      ✨ Ngay khi tiệm đan xong và lên đơn SPX, mã vận đơn sẽ tự động gắn vào đây (và gửi về Gmail của bạn) để bạn theo dõi từng trạm giao hàng!
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* ADMIN VIEW: Clean Route Map / Crafting + Unified Goship Card + Collapsible Manual Tools */}
            {isAdmin && (
              <View style={{ marginTop: 12, gap: 12 }}>
                {/* Route Map (when shipping) OR Compact Crafting Stage Updater (before shipping) */}
                {isShippingStage ? (
                  <ShopeeDeliveryRouteMap
                    order={order}
                    checkpoints={combinedJourneyEvents}
                    loadingCheckpoints={loadingCheckpoints}
                    onRefresh={() => void refreshLiveSpxJourney(true)}
                    onCopyTracking={(code) => handleCopy(code, 'track_code')}
                    copiedTracking={copiedKey === 'track_code'}
                    warehouseOrigin={publicWarehouseOrigin}
                  />
                ) : (
                  <View
                    style={{
                      backgroundColor: '#FAF7F2',
                      borderWidth: 1,
                      borderColor: '#ECE3D6',
                      borderRadius: 12,
                      padding: 12,
                      gap: 9,
                    }}>
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '800',
                        color: '#3D2B1F',
                      }}>
                      Tiến độ đan thủ công (hiển thị cho khách)
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {HANDMADE_CRAFTING_STAGES.map((st) => {
                        const isCurr = order.shippingAddress?.craftingStage === st.key;
                        return (
                          <TouchableOpacity
                            key={st.key}
                            disabled={Boolean(savingCraftStage)}
                            onPress={() => void handleAdminUpdateCrafting(st.key)}
                            activeOpacity={0.8}
                            style={{
                              backgroundColor: isCurr ? '#3D2B1F' : '#FFFFFF',
                              borderWidth: 1,
                              borderColor: isCurr ? '#3D2B1F' : '#DFD3C3',
                              borderRadius: 999,
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                            }}>
                            <Text
                              style={{
                                fontSize: 11.5,
                                fontWeight: '700',
                                color: isCurr ? '#FFFDF9' : '#5C4332',
                              }}>
                              {savingCraftStage === st.key
                                ? 'Đang lưu...'
                                : isCurr
                                  ? `✓ ${st.shortLabel}`
                                  : st.shortLabel}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      <TextInput
                        style={{
                          flex: 1,
                          minWidth: 180,
                          backgroundColor: '#FFFFFF',
                          borderWidth: 1,
                          borderColor: '#E5D5C3',
                          borderRadius: 9,
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                          fontSize: 16,
                          color: '#3D2B1F',
                        }}
                        placeholder="Ghi chú ngắn cho khách (tuỳ chọn)..."
                        placeholderTextColor={COLORS.lightText}
                        value={craftingNoteInput}
                        onChangeText={setCraftingNoteInput}
                      />
                      <TouchableOpacity
                        onPress={() =>
                          void handleAdminUpdateCrafting(
                            order.shippingAddress?.craftingStage || 'crocheting'
                          )
                        }
                        style={{
                          backgroundColor: '#3D2B1F',
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderRadius: 9,
                          justifyContent: 'center',
                        }}>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: '#FFFDF9',
                          }}>
                          Lưu
                        </Text>
                      </TouchableOpacity>
                    </View>
                    {craftSavedBanner && (
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '700',
                          color: '#15803D',
                        }}>
                        Đã cập nhật tiến độ cho khách.
                      </Text>
                    )}
                  </View>
                )}

                {/* Unified Calm Goship SPX Panel (Warm Boutique Neutral, Zero Nested Clutter) */}
                <View
                  style={{
                    backgroundColor: '#FAF7F2',
                    borderWidth: 1,
                    borderColor: '#E6DDD0',
                    borderRadius: 12,
                    padding: 12,
                    gap: 10,
                  }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '800',
                          color: '#3D2B1F',
                        }}>
                        Vận đơn SPX (Goship)
                      </Text>
                      <Text
                        style={{
                          fontSize: 11.5,
                          color: '#6E5A4B',
                          lineHeight: 16,
                        }}
                        numberOfLines={2}>
                        Kho: {[
                          warehouseDraft.fromStreet,
                          warehouseDraft.fromWard,
                          warehouseDraft.fromDistrict,
                          warehouseDraft.fromCity,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        setWarehouseSaveError(null);
                        setShowWarehouseEditor((v) => !v);
                      }}
                      activeOpacity={0.8}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        backgroundColor: showWarehouseEditor ? '#3D2B1F' : '#FFFFFF',
                        borderWidth: 1,
                        borderColor: showWarehouseEditor ? '#3D2B1F' : '#DFD3C3',
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                      }}>
                      <Settings
                        size={12}
                        color={showWarehouseEditor ? '#FFFDF9' : '#5C4332'}
                      />
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '700',
                          color: showWarehouseEditor ? '#FFFDF9' : '#3D2B1F',
                        }}>
                        {showWarehouseEditor ? 'Đóng' : 'Sửa kho'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {warehouseSaveBanner ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        backgroundColor: '#ECFDF5',
                        borderWidth: 1,
                        borderColor: '#A7F3D0',
                        borderRadius: 8,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                      }}>
                      <Text
                        style={{
                          flex: 1,
                          fontSize: 11.5,
                          fontWeight: '700',
                          color: '#166534',
                        }}>
                        {warehouseSaveBanner}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setWarehouseSaveBanner(null)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                        <X size={13} color="#166534" />
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  {showWarehouseEditor && (
                    <View
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: 10,
                        padding: 10,
                        borderWidth: 1,
                        borderColor: '#E2D6C8',
                        gap: 8,
                      }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        <TextInput
                          style={[
                            styles.trackingInput,
                            { flex: 1, minWidth: 130, fontSize: 16 },
                          ]}
                          value={warehouseDraft.senderName}
                          onChangeText={(t) =>
                            setWarehouseDraft((p) => ({ ...p, senderName: t }))
                          }
                          placeholder="Tên shop gửi"
                        />
                        <TextInput
                          style={[
                            styles.trackingInput,
                            { flex: 1, minWidth: 130, fontSize: 16 },
                          ]}
                          value={warehouseDraft.senderPhone}
                          onChangeText={(t) =>
                            setWarehouseDraft((p) => ({ ...p, senderPhone: t }))
                          }
                          keyboardType="phone-pad"
                          placeholder="SĐT người gửi"
                        />
                      </View>

                      {hasGoshipToken && (
                        <View style={{ gap: 6 }}>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                            {(
                              [
                                {
                                  key: 'city',
                                  label: warehouseDraft.fromCity || 'Chọn Tỉnh / TP',
                                  hasCode: Boolean(warehouseDraft.fromCityCode),
                                },
                                {
                                  key: 'district',
                                  label: warehouseDraft.fromDistrict || 'Chọn Quận / Huyện',
                                  hasCode: Boolean(warehouseDraft.fromDistrictCode),
                                },
                                {
                                  key: 'ward',
                                  label: warehouseDraft.fromWard || 'Chọn Phường / Xã',
                                  hasCode: Boolean(warehouseDraft.fromWardCode),
                                },
                              ] as const
                            ).map((sel) => (
                              <TouchableOpacity
                                key={sel.key}
                                onPress={() => void handleOpenGoshipLocPicker(sel.key)}
                                activeOpacity={0.8}
                                style={{
                                  flex: 1,
                                  minWidth: 120,
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 4,
                                  backgroundColor:
                                    activeLocDropdown === sel.key ? '#FAF5EE' : '#FFFFFF',
                                  borderWidth: 1,
                                  borderColor:
                                    activeLocDropdown === sel.key
                                      ? '#3D2B1F'
                                      : sel.hasCode
                                        ? '#86EFAC'
                                        : '#DFD3C3',
                                  borderRadius: 9,
                                  paddingHorizontal: 10,
                                  paddingVertical: 8,
                                }}>
                                <Text
                                  style={{
                                    flex: 1,
                                    minWidth: 0,
                                    fontSize: 12,
                                    fontWeight: '700',
                                    color: '#3D2B1F',
                                  }}
                                  numberOfLines={1}>
                                  {sel.label}
                                </Text>
                                <ChevronDown size={13} color="#6E5A4B" />
                              </TouchableOpacity>
                            ))}
                          </View>

                          {activeLocDropdown && (
                            <View
                              style={{
                                backgroundColor: '#FAF7F2',
                                borderWidth: 1,
                                borderColor: '#DFD3C3',
                                borderRadius: 10,
                                padding: 8,
                                gap: 6,
                              }}>
                              <View
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 6,
                                }}>
                                <TextInput
                                  style={[
                                    styles.trackingInput,
                                    { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: 6 },
                                  ]}
                                  value={locSearchQuery}
                                  onChangeText={setLocSearchQuery}
                                  placeholder={
                                    activeLocDropdown === 'city'
                                      ? 'Tìm Tỉnh / Thành phố...'
                                      : activeLocDropdown === 'district'
                                        ? 'Tìm Quận / Huyện...'
                                        : 'Tìm Phường / Xã...'
                                  }
                                  placeholderTextColor={COLORS.lightText}
                                />
                                <TouchableOpacity
                                  onPress={() => setActiveLocDropdown(null)}
                                  style={{
                                    padding: 6,
                                    borderRadius: 8,
                                    backgroundColor: '#ECE3D6',
                                  }}>
                                  <X size={14} color="#3D2B1F" />
                                </TouchableOpacity>
                              </View>

                              {loadingGoshipLoc ? (
                                <View
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 8,
                                    paddingVertical: 6,
                                  }}>
                                  <ActivityIndicator size="small" color="#3D2B1F" />
                                  <Text style={{ fontSize: 12, color: '#6E5A4B' }}>
                                    Đang tải danh sách Goship...
                                  </Text>
                                </View>
                              ) : (
                                <ScrollView
                                  style={{ maxHeight: 170 }}
                                  nestedScrollEnabled>
                                  <View style={{ gap: 4 }}>
                                    {(activeLocDropdown === 'city'
                                      ? goshipCities
                                      : activeLocDropdown === 'district'
                                        ? goshipDistricts
                                        : goshipWards
                                    )
                                      .filter((it) => {
                                        const q = locSearchQuery
                                          .trim()
                                          .toLowerCase()
                                          .normalize('NFD')
                                          .replace(/[\u0300-\u036f]/g, '')
                                          .replace(/đ/g, 'd');
                                        if (!q) return true;
                                        const n = it.name
                                          .toLowerCase()
                                          .normalize('NFD')
                                          .replace(/[\u0300-\u036f]/g, '')
                                          .replace(/đ/g, 'd');
                                        return n.includes(q);
                                      })
                                      .slice(0, 60)
                                      .map((it) => (
                                        <TouchableOpacity
                                          key={it.id}
                                          onPress={() =>
                                            handleSelectGoshipLocItem(
                                              activeLocDropdown,
                                              it
                                            )
                                          }
                                          style={{
                                            backgroundColor: '#FFFFFF',
                                            borderWidth: 1,
                                            borderColor: '#ECE3D6',
                                            borderRadius: 8,
                                            paddingHorizontal: 10,
                                            paddingVertical: 8,
                                          }}>
                                          <Text
                                            style={{
                                              fontSize: 12.5,
                                              fontWeight: '600',
                                              color: '#3D2B1F',
                                            }}>
                                            {it.name}
                                          </Text>
                                        </TouchableOpacity>
                                      ))}
                                  </View>
                                </ScrollView>
                              )}
                            </View>
                          )}
                        </View>
                      )}

                      {!hasGoshipToken && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          <TextInput
                            style={[
                              styles.trackingInput,
                              { flex: 1, minWidth: 120, fontSize: 16 },
                            ]}
                            value={warehouseDraft.fromCity}
                            onChangeText={(t) =>
                              setWarehouseDraft((p) => ({
                                ...p,
                                fromCity: t,
                                fromCityCode: '',
                                fromDistrictCode: '',
                                fromWardCode: '',
                              }))
                            }
                            placeholder="Tỉnh / Thành phố"
                          />
                          <TextInput
                            style={[
                              styles.trackingInput,
                              { flex: 1, minWidth: 130, fontSize: 16 },
                            ]}
                            value={warehouseDraft.fromDistrict}
                            onChangeText={(t) =>
                              setWarehouseDraft((p) => ({
                                ...p,
                                fromDistrict: t,
                                fromDistrictCode: '',
                                fromWardCode: '',
                              }))
                            }
                            placeholder="Quận / Huyện"
                          />
                          <TextInput
                            style={[
                              styles.trackingInput,
                              { flex: 1, minWidth: 130, fontSize: 16 },
                            ]}
                            value={warehouseDraft.fromWard}
                            onChangeText={(t) =>
                              setWarehouseDraft((p) => ({
                                ...p,
                                fromWard: t,
                                fromWardCode: '',
                              }))
                            }
                            placeholder="Phường / Xã"
                          />
                        </View>
                      )}

                      <TextInput
                        style={[styles.trackingInput, { fontSize: 16 }]}
                        value={warehouseDraft.fromStreet}
                        onChangeText={(t) =>
                          setWarehouseDraft((p) => ({ ...p, fromStreet: t }))
                        }
                        placeholder="Số nhà, tên đường lấy hàng"
                      />

                      {warehouseSaveError ? (
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '700',
                            color: '#B91C1C',
                            lineHeight: 16,
                          }}>
                          {warehouseSaveError}
                        </Text>
                      ) : null}

                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 8,
                          paddingTop: 2,
                        }}>
                        <TouchableOpacity
                          onPress={() => void handleSaveWarehouse()}
                          disabled={savingWarehouse}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            backgroundColor: '#3D2B1F',
                            paddingHorizontal: 14,
                            paddingVertical: 8,
                            borderRadius: 9,
                          }}>
                          {savingWarehouse ? (
                            <ActivityIndicator size="small" color="#FFFDF9" />
                          ) : null}
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '800',
                              color: '#FFFDF9',
                            }}>
                            {savingWarehouse ? 'Đang lưu...' : 'Lưu địa chỉ kho'}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => handleCopy(goshipWebhookUrl, 'wh_url')}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 9,
                            paddingVertical: 6,
                            borderRadius: 8,
                            backgroundColor: '#FAF7F2',
                            borderWidth: 1,
                            borderColor: '#E6DDD0',
                          }}>
                          <Copy size={11} color="#5C4332" />
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '700',
                              color: copiedKey === 'wh_url' ? '#15803D' : '#5C4332',
                            }}>
                            {copiedKey === 'wh_url' ? 'Đã chép Webhook' : 'Chép link Webhook'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {order.status === 'pending_payment' ? (
                    <View
                      style={{
                        backgroundColor: '#FEF2F2',
                        borderWidth: 1,
                        borderColor: '#FECACA',
                        borderRadius: 9,
                        padding: 10,
                      }}>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: '#991B1B',
                        }}>
                        Đã khóa tạo vận đơn vì khách chưa chuyển khoản thanh toán.
                      </Text>
                    </View>
                  ) : savedTracking || order.shippingAddress?.goshipShipmentId ? (
                    <View
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderWidth: 1,
                        borderColor: '#E6DDD0',
                        borderRadius: 10,
                        padding: 10,
                        gap: 8,
                      }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 8,
                        }}>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 7,
                            flex: 1,
                            minWidth: 150,
                          }}>
                          <View
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 4,
                              backgroundColor: '#16A34A',
                            }}
                          />
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '800',
                              color: '#1E293B',
                            }}
                            numberOfLines={1}>
                            {savedCarrier || 'SPX'} • {savedTracking || order.shippingAddress?.goshipShipmentId}
                          </Text>
                        </View>

                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 6,
                          }}>
                          <TouchableOpacity
                            onPress={() => void refreshLiveSpxJourney(true)}
                            disabled={syncingGoshipForce || cancellingGoship}
                            activeOpacity={0.85}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              backgroundColor: '#FAF7F2',
                              borderWidth: 1,
                              borderColor: '#DFD3C3',
                              paddingHorizontal: 9,
                              paddingVertical: 6,
                              borderRadius: 8,
                            }}>
                            {syncingGoshipForce ? (
                              <ActivityIndicator size="small" color="#3D2B1F" />
                            ) : (
                              <RefreshCw size={12} color="#3D2B1F" />
                            )}
                            <Text
                              style={{
                                fontSize: 11.5,
                                fontWeight: '700',
                                color: '#3D2B1F',
                              }}>
                              {syncingGoshipForce ? 'Đang đồng bộ...' : 'Đồng bộ'}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            onPress={() => void handleCancelOrUnlinkGoship(false)}
                            disabled={cancellingGoship || syncingGoshipForce}
                            activeOpacity={0.85}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              backgroundColor: confirmCancelWaybill ? '#DC2626' : '#FFFFFF',
                              borderWidth: 1,
                              borderColor: confirmCancelWaybill ? '#B91C1C' : '#FECACA',
                              paddingHorizontal: 9,
                              paddingVertical: 6,
                              borderRadius: 8,
                            }}>
                            {cancellingGoship ? (
                              <ActivityIndicator
                                size="small"
                                color={confirmCancelWaybill ? '#FFFFFF' : '#B91C1C'}
                              />
                            ) : (
                              <Trash2
                                size={12}
                                color={confirmCancelWaybill ? '#FFFFFF' : '#B91C1C'}
                              />
                            )}
                            <Text
                              style={{
                                fontSize: 11.5,
                                fontWeight: '700',
                                color: confirmCancelWaybill ? '#FFFFFF' : '#B91C1C',
                              }}>
                              {cancellingGoship
                                ? 'Đang gỡ...'
                                : confirmCancelWaybill
                                  ? 'Bấm lại để xác nhận gỡ'
                                  : 'Huỷ / Gỡ mã'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {canForceUnlinkWaybill && (
                        <TouchableOpacity
                          onPress={() => void handleCancelOrUnlinkGoship(true)}
                          disabled={cancellingGoship}
                          activeOpacity={0.85}
                          style={{
                            alignSelf: 'flex-start',
                            backgroundColor: '#991B1B',
                            paddingHorizontal: 11,
                            paddingVertical: 7,
                            borderRadius: 8,
                          }}>
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: '700',
                              color: '#FFFFFF',
                            }}>
                            Gỡ mã khỏi web (đã huỷ trực tiếp trên Goship)
                          </Text>
                        </TouchableOpacity>
                      )}

                      {goshipActionError ? (
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '600',
                            color: '#B91C1C',
                            lineHeight: 16,
                          }}>
                          {goshipActionError}
                        </Text>
                      ) : null}
                    </View>
                  ) : (
                    (() => {
                      const parcelSpecs = getParsedParcelSpecs();
                      const totalParcelItems = Math.max(
                        1,
                        (order.items || []).reduce(
                          (sum, it) => sum + Math.max(1, Number(it.quantity) || 1),
                          0
                        ) + (order.shippingAddress?.bonusGiftProductName ? 1 : 0)
                      );
                      const isVolumetricHigher =
                        parcelSpecs.volumetricWeightGrams > parcelSpecs.weightGrams;

                      return (
                        <>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              gap: 8,
                            }}>
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 5,
                                backgroundColor: '#FFFFFF',
                                borderWidth: 1,
                                borderColor: '#DFD3C3',
                                borderRadius: 9,
                                paddingHorizontal: 9,
                                paddingVertical: 5,
                              }}>
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '600',
                                  color: '#6E5A4B',
                                }}>
                                Khối lượng
                              </Text>
                              <TextInput
                                style={{
                                  width: 52,
                                  fontSize: 16,
                                  fontWeight: '800',
                                  color: '#3D2B1F',
                                  textAlign: 'center',
                                }}
                                keyboardType="numeric"
                                value={parcelWeightInput}
                                onChangeText={(v) => {
                                  setParcelWeightInput(v.replace(/[^0-9]/g, ''));
                                  setGoshipRates(null);
                                }}
                              />
                              <Text style={{ fontSize: 12, color: '#6E5A4B' }}>g</Text>
                            </View>

                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 4,
                                backgroundColor: '#FFFFFF',
                                borderWidth: 1,
                                borderColor: '#DFD3C3',
                                borderRadius: 9,
                                paddingHorizontal: 9,
                                paddingVertical: 5,
                              }}>
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '600',
                                  color: '#6E5A4B',
                                  marginRight: 2,
                                }}>
                                D×R×C
                              </Text>
                              <TextInput
                                style={{
                                  width: 34,
                                  fontSize: 16,
                                  fontWeight: '800',
                                  color: '#3D2B1F',
                                  textAlign: 'center',
                                }}
                                keyboardType="numeric"
                                placeholder="10"
                                value={parcelLengthInput}
                                onChangeText={(v) => {
                                  setParcelLengthInput(v.replace(/[^0-9]/g, ''));
                                  setGoshipRates(null);
                                }}
                              />
                              <Text style={{ fontSize: 12, color: '#9A8879' }}>×</Text>
                              <TextInput
                                style={{
                                  width: 34,
                                  fontSize: 16,
                                  fontWeight: '800',
                                  color: '#3D2B1F',
                                  textAlign: 'center',
                                }}
                                keyboardType="numeric"
                                placeholder="10"
                                value={parcelWidthInput}
                                onChangeText={(v) => {
                                  setParcelWidthInput(v.replace(/[^0-9]/g, ''));
                                  setGoshipRates(null);
                                }}
                              />
                              <Text style={{ fontSize: 12, color: '#9A8879' }}>×</Text>
                              <TextInput
                                style={{
                                  width: 34,
                                  fontSize: 16,
                                  fontWeight: '800',
                                  color: '#3D2B1F',
                                  textAlign: 'center',
                                }}
                                keyboardType="numeric"
                                placeholder="8"
                                value={parcelHeightInput}
                                onChangeText={(v) => {
                                  setParcelHeightInput(v.replace(/[^0-9]/g, ''));
                                  setGoshipRates(null);
                                }}
                              />
                              <Text style={{ fontSize: 12, color: '#6E5A4B' }}>cm</Text>
                            </View>

                            <TouchableOpacity
                              onPress={() => void handleQuoteGoshipSpx()}
                              disabled={quotingGoship}
                              activeOpacity={0.85}
                              style={{
                                flex: 1,
                                minWidth: 190,
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                backgroundColor: '#3D2B1F',
                                paddingHorizontal: 14,
                                paddingVertical: 10,
                                borderRadius: 10,
                              }}>
                              {quotingGoship ? (
                                <ActivityIndicator size="small" color="#FFFDF9" />
                              ) : (
                                <Truck size={15} color="#FFFDF9" />
                              )}
                              <Text
                                style={{
                                  fontSize: 12.5,
                                  fontWeight: '800',
                                  color: '#FFFDF9',
                                }}>
                                {hasGoshipToken
                                  ? 'Xem cước & Lên đơn SPX'
                                  : 'Tạo đơn SPX (Chưa cấu hình Token)'}
                              </Text>
                            </TouchableOpacity>
                          </View>

                          <Text
                            style={{
                              fontSize: 11.5,
                              lineHeight: 16,
                              color: isVolumetricHigher ? '#B45309' : '#6E5A4B',
                              fontWeight: isVolumetricHigher ? '700' : '500',
                            }}>
                            {isVolumetricHigher
                              ? `⚠️ SL: ${totalParcelItems} món • Cân quy đổi (${parcelSpecs.lengthCm}×${parcelSpecs.widthCm}×${parcelSpecs.heightCm} cm) = ${parcelSpecs.volumetricWeightGrams}g > cân thực ${parcelSpecs.weightGrams}g → Goship sẽ tính ${parcelSpecs.billableWeightGrams}g`
                              : `📦 SL: ${totalParcelItems} món • Cân thực: ${parcelSpecs.weightGrams}g • Quy đổi (${parcelSpecs.lengthCm}×${parcelSpecs.widthCm}×${parcelSpecs.heightCm} cm): ${parcelSpecs.volumetricWeightGrams}g → Tính cước: ${parcelSpecs.billableWeightGrams}g`}
                          </Text>

                          {goshipRates && goshipRates.length > 0 && (
                            <View
                              style={{
                                backgroundColor: '#FFFFFF',
                                borderRadius: 10,
                                padding: 10,
                                borderWidth: 1,
                                borderColor: '#DFD3C3',
                                gap: 8,
                              }}>
                              <Text
                                style={{
                                  fontSize: 11.5,
                                  color: '#6E5A4B',
                                  lineHeight: 16,
                                }}>
                                <Text style={{ fontWeight: '800', color: '#3D2B1F' }}>
                                  Lấy tại:{' '}
                                </Text>
                                {[
                                  quoteResolvedFrom?.street || warehouseDraft.fromStreet,
                                  quoteResolvedFrom?.ward || warehouseDraft.fromWard,
                                  quoteResolvedFrom?.district || warehouseDraft.fromDistrict,
                                  quoteResolvedFrom?.city || warehouseDraft.fromCity,
                                ]
                                  .filter(Boolean)
                                  .join(', ')}
                              </Text>
                              <Text
                                style={{
                                  fontSize: 11.5,
                                  color: '#6E5A4B',
                                  lineHeight: 16,
                                }}>
                                <Text style={{ fontWeight: '800', color: '#3D2B1F' }}>
                                  Kiện hàng:{' '}
                                </Text>
                                {parcelSpecs.weightGrams}g ({parcelSpecs.lengthCm}×
                                {parcelSpecs.widthCm}×{parcelSpecs.heightCm} cm) • Tính cước:{' '}
                                {parcelSpecs.billableWeightGrams}g • SL: {totalParcelItems} món
                              </Text>

                              {goshipRates.slice(0, 5).map((rt) => {
                                const active = selectedRateId === rt.id;
                                return (
                                  <TouchableOpacity
                                    key={rt.id}
                                    onPress={() => setSelectedRateId(rt.id)}
                                    style={{
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: 8,
                                      padding: 9,
                                      borderRadius: 9,
                                      borderWidth: active ? 1.5 : 1,
                                      borderColor: active ? '#3D2B1F' : '#ECE3D6',
                                      backgroundColor: active ? '#FAF5EE' : '#FFFFFF',
                                    }}>
                                    <View style={{ flex: 1, minWidth: 0 }}>
                                      <Text
                                        style={{
                                          fontSize: 12.5,
                                          fontWeight: '800',
                                          color: '#3D2B1F',
                                        }}>
                                        {rt.carrierName} — {rt.service}
                                      </Text>
                                      <Text
                                        style={{
                                          fontSize: 11,
                                          color: '#7A6555',
                                        }}>
                                        {rt.expected} • COD: {formatVND(codAmount)}
                                      </Text>
                                    </View>
                                    <Text
                                      style={{
                                        fontSize: 13,
                                        fontWeight: '900',
                                        color: '#3D2B1F',
                                      }}>
                                      {formatVND(rt.totalFee)}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}

                              <TouchableOpacity
                                onPress={() => void handleConfirmCreateGoshipSpx()}
                                disabled={creatingGoship || !selectedRateId}
                                activeOpacity={0.85}
                                style={{
                                  backgroundColor: '#15803D',
                                  paddingVertical: 10,
                                  paddingHorizontal: 14,
                                  borderRadius: 9,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexDirection: 'row',
                                  gap: 6,
                                }}>
                                {creatingGoship ? (
                                  <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                  <CheckCircle2 size={15} color="#FFFFFF" />
                                )}
                                <Text
                                  style={{
                                    fontSize: 12.5,
                                    fontWeight: '800',
                                    color: '#FFFFFF',
                                  }}>
                                  Xác nhận lên đơn & Gắn mã cho khách
                                </Text>
                              </TouchableOpacity>
                            </View>
                          )}

                          {goshipActionError ? (
                            <Text
                              style={{
                                fontSize: 11.5,
                                fontWeight: '600',
                                color: '#B91C1C',
                                lineHeight: 16,
                              }}>
                              {goshipActionError}
                            </Text>
                          ) : null}
                        </>
                      );
                    })()
                  )}

                  {goshipCreatedBanner ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 8,
                        backgroundColor: '#FFFFFF',
                        borderWidth: 1,
                        borderColor: '#DFD3C3',
                        borderRadius: 8,
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                      }}>
                      <Text
                        style={{
                          flex: 1,
                          fontSize: 11.5,
                          fontWeight: '600',
                          color: '#3D2B1F',
                          lineHeight: 16,
                        }}>
                        {goshipCreatedBanner}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setGoshipCreatedBanner(null)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                        <X size={13} color="#7A6555" />
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>

                {/* Collapsible Manual Fallback Tools (Closed by default for zero visual clutter!) */}
                <View
                  style={{
                    borderWidth: 1,
                    borderColor: '#ECE3D6',
                    borderRadius: 12,
                    backgroundColor: '#FFFFFF',
                    overflow: 'hidden',
                  }}>
                  <TouchableOpacity
                    onPress={() => setShowManualTools((v) => !v)}
                    activeOpacity={0.75}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      gap: 8,
                    }}>
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '700',
                        color: '#5C4332',
                      }}>
                      Công cụ thủ công (Chép phiếu, CSV, gắn mã vận đơn tay)
                    </Text>
                    {showManualTools ? (
                      <ChevronUp size={16} color="#6E5A4B" />
                    ) : (
                      <ChevronDown size={16} color="#6E5A4B" />
                    )}
                  </TouchableOpacity>

                  {showManualTools && (
                    <View
                      style={{
                        paddingHorizontal: 12,
                        paddingBottom: 12,
                        paddingTop: 4,
                        gap: 10,
                        borderTopWidth: 1,
                        borderTopColor: '#F3ECE2',
                      }}>
                      <TouchableOpacity
                        style={[
                          styles.copyFullSlipBtn,
                          copiedKey === 'full_slip' && styles.copyFullSlipBtnDone,
                        ]}
                        onPress={() =>
                          handleCopy(formatShippingSlipForClipboard(order), 'full_slip')
                        }
                        activeOpacity={0.85}>
                        {copiedKey === 'full_slip' ? (
                          <CheckCircle2 size={16} color="#15803D" />
                        ) : (
                          <Copy size={15} color="#FAF5EE" />
                        )}
                        <Text
                          style={[
                            styles.copyFullSlipText,
                            copiedKey === 'full_slip' && { color: '#15803D' },
                          ]}>
                          {copiedKey === 'full_slip'
                            ? 'Đã chép toàn bộ phiếu giao hàng'
                            : 'Chép toàn bộ thông tin đơn Ship'}
                        </Text>
                      </TouchableOpacity>

                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {[
                          { key: 'gs_order_id', label: 'Mã đơn', val: order.id },
                          {
                            key: 'gs_name',
                            label: 'Tên khách',
                            val: order.shippingAddress?.fullName || 'Khách hàng',
                          },
                          {
                            key: 'gs_phone',
                            label: 'SĐT',
                            val: order.shippingAddress?.phone || '',
                          },
                          {
                            key: 'gs_detail',
                            label: 'Địa chỉ',
                            val: order.shippingAddress?.detailAddress || fullAddress,
                          },
                          {
                            key: 'gs_cod',
                            label: `COD (${codAmount})`,
                            val: String(codAmount),
                          },
                          {
                            key: 'gs_items',
                            label: 'Tên SP & Thiệp',
                            val: order.items
                              .map((i) => {
                                const c = i.product.giftCardNote
                                  ? ` [Thiệp: ${i.product.giftCardNote}]`
                                  : '';
                                return `${i.product.name} (x${i.quantity})${c}`;
                              })
                              .join(', '),
                          },
                        ].map((btn) => (
                          <TouchableOpacity
                            key={btn.key}
                            style={styles.portalChip}
                            onPress={() => handleCopy(btn.val, btn.key)}
                            activeOpacity={0.8}>
                            <Text style={styles.portalChipText}>
                              {copiedKey === btn.key ? 'Đã chép' : `Chép ${btn.label}`}
                            </Text>
                          </TouchableOpacity>
                        ))}
                        <TouchableOpacity
                          style={[
                            styles.portalChip,
                            { backgroundColor: '#3D2B1F', borderColor: '#3D2B1F' },
                          ]}
                          onPress={() => exportOrdersToGoshipCsv([order])}
                          activeOpacity={0.8}>
                          <Text style={[styles.portalChipText, { color: '#FFFDF9' }]}>
                            Tải CSV Goship
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View style={styles.portalRow}>
                        <Text style={styles.portalHint}>Mở nhanh web đặt ship:</Text>
                        <View style={styles.portalPillsWrap}>
                          {ADMIN_BOOKING_PORTALS.map((p) => (
                            <TouchableOpacity
                              key={p.name}
                              style={styles.portalChip}
                              onPress={() => Linking.openURL(p.url)}>
                              <Text style={styles.portalChipText}>{p.name}</Text>
                              <ExternalLink size={11} color="#5C4332" />
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>

                      <View style={styles.toolkitDivider} />

                      <Text style={styles.toolkitStepTitle}>
                        Gắn đơn vị vận chuyển & Mã vận đơn thủ công
                      </Text>

                      <View style={styles.carrierChipsWrap}>
                        {SHIPPING_CARRIERS.map((c) => {
                          const active = selectedCarrier === c.shortLabel;
                          return (
                            <TouchableOpacity
                              key={c.id}
                              style={[
                                styles.carrierChip,
                                active && styles.carrierChipActive,
                              ]}
                              onPress={() => setSelectedCarrier(c.shortLabel)}
                              activeOpacity={0.8}>
                              <Text
                                style={[
                                  styles.carrierChipText,
                                  active && styles.carrierChipTextActive,
                                ]}>
                                {c.shortLabel}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      <TextInput
                        style={styles.trackingInput}
                        placeholder="Nhập mã vận đơn hoặc dán link theo dõi..."
                        placeholderTextColor={COLORS.lightText}
                        value={trackingInput}
                        onChangeText={setTrackingInput}
                      />

                      <View style={styles.saveTrackingActions}>
                        <TouchableOpacity
                          style={styles.saveAndShipBtn}
                          onPress={() => handleSaveTracking(true)}
                          activeOpacity={0.85}>
                          <Truck size={15} color="#FFFDF9" />
                          <Text style={styles.saveAndShipBtnText}>
                            Lưu vận đơn & Báo đang giao
                          </Text>
                        </TouchableOpacity>

                        {trackingUrl && (savedTracking || trackingInput.trim()) ? (
                          <TouchableOpacity
                            style={styles.testTrackBtn}
                            onPress={() => Linking.openURL(trackingUrl)}>
                            <ExternalLink size={14} color="#3D2B1F" />
                            <Text style={styles.testTrackBtnText}>Tra cứu</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>

                      {savedNotice && (
                        <Text style={styles.savedNoticeText}>
                          Đã lưu mã vận đơn & gửi Email thông báo cho khách.
                        </Text>
                      )}
                    </View>
                  )}
                </View>
              </View>
            )}
          </View>
          )}

          {/* Compact CTA when viewing "Hoàn thành" -> switch to "Đánh giá" */}
          {order.status === 'Hoàn thành' &&
            !order.isMaskedGuestView &&
            activeCompletedTab === 'detail' && (
              <TouchableOpacity
                onPress={() => setActiveCompletedTab('review')}
                activeOpacity={0.85}
                style={[
                  styles.section,
                  isMobile && styles.sectionMobile,
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    backgroundColor: '#FFF1EE',
                    borderWidth: 1,
                    borderColor: '#FFCCC2',
                  },
                ]}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    flex: 1,
                    minWidth: 0,
                  }}>
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: '#EE4D2D',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Gift size={17} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={{
                        fontSize: 13.5,
                        fontWeight: '800',
                        color: '#0F172A',
                      }}
                      numberOfLines={1}>
                      Mục Đánh giá & Nhận quà 60.000₫
                    </Text>
                    <Text
                      style={{
                        fontSize: 11.5,
                        color: '#475569',
                        marginTop: 1,
                      }}
                      numberOfLines={1}>
                      Gửi ảnh minh chứng nhận Gói Quà 60k & Mã -15.000₫ qua Chat
                    </Text>
                  </View>
                </View>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '800',
                    color: '#EE4D2D',
                  }}>
                  Mở ngay ›
                </Text>
              </TouchableOpacity>
            )}

          {/* 3B. DEDICATED "ĐÁNH GIÁ" TAB SECTION (SHOWN AFTER "HOÀN THÀNH") */}
          {order.status === 'Hoàn thành' &&
            !order.isMaskedGuestView &&
            activeCompletedTab === 'review' && (
            <View
              style={[
                styles.section,
                isMobile && styles.sectionMobile,
                { gap: 12 },
              ]}>
              {/* Clean Modern E-Commerce Header */}
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: 10,
                  paddingBottom: 4,
                  borderBottomWidth: 1,
                  borderBottomColor: '#F1ECE4',
                }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: '#FFF1EE',
                    borderWidth: 1,
                    borderColor: '#FFD5CC',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 1,
                  }}>
                  <Gift size={17} color="#EE4D2D" />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text
                    style={{
                      fontSize: 14.5,
                      fontWeight: '800',
                      color: '#0F172A',
                    }}>
                    Ưu đãi dành riêng sau khi nhận hàng
                  </Text>
                  <Text
                    style={{
                      fontSize: 12,
                      color: '#64748B',
                      lineHeight: 17,
                    }}>
                    Chọn 1 hoặc cả 2 mục bên dưới và đính kèm ảnh chụp màn hình. Tiệm sẽ gửi{' '}
                    <Text style={{ fontWeight: '700', color: '#0F172A' }}>
                      Mã Voucher cá nhân
                    </Text>{' '}
                    ngay trong khung Chat của bạn.
                  </Text>
                </View>
              </View>

              {/* ================= MỤC 0: ĐÁNH GIÁ SAO SẢN PHẨM ĐÃ NHẬN (HIỂN THỊ TRỰC TIẾP TRÊN THẺ SẢN PHẨM) ================= */}
              <View
                style={{
                  backgroundColor: '#FFFDF9',
                  borderWidth: 1,
                  borderColor: '#EADBC8',
                  borderRadius: 14,
                  padding: 13,
                  gap: 10,
                }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 180 }}>
                    <Star size={16} color={COLORS.starYellow} fill={COLORS.starYellow} />
                    <Text
                      style={{
                        fontSize: 13.5,
                        fontWeight: '800',
                        color: '#3D2B1F',
                        flex: 1,
                      }}>
                      Đánh giá sao cho sản phẩm trong đơn
                    </Text>
                  </View>
                  <Text style={{ fontSize: 11.5, fontWeight: '600', color: '#7A6552' }}>
                    Cập nhật trực tiếp lên trang sản phẩm
                  </Text>
                </View>

                {reviewedItemIds.__order_all__ ? (
                  <View
                    style={{
                      backgroundColor: '#ECFDF5',
                      borderWidth: 1,
                      borderColor: '#A7F3D0',
                      borderRadius: 10,
                      padding: 10,
                    }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#065F46' }}>
                      ✅ Cảm ơn bạn! Đánh giá sao của bạn đã được hiển thị trên thẻ sản phẩm của Tiệm.
                    </Text>
                  </View>
                ) : (
                  <View style={{ gap: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#4A3728' }}>
                        Chất lượng sản phẩm:
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <TouchableOpacity
                            key={star}
                            onPress={() => setItemRating(star)}
                            activeOpacity={0.75}
                            hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}>
                            <Star
                              size={24}
                              color={COLORS.starYellow}
                              fill={star <= itemRating ? COLORS.starYellow : 'transparent'}
                            />
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {QUICK_FEEDBACK_CHIPS.map((chip) => {
                        const active = itemSelectedTags.includes(chip);
                        return (
                          <TouchableOpacity
                            key={chip}
                            onPress={() =>
                              setItemSelectedTags((prev) =>
                                prev.includes(chip)
                                  ? prev.filter((c) => c !== chip)
                                  : [...prev, chip]
                              )
                            }
                            activeOpacity={0.8}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                              borderRadius: 999,
                              borderWidth: 1,
                              borderColor: active ? '#5C4033' : '#E2D4C4',
                              backgroundColor: active ? '#5C4033' : '#FAF6F0',
                            }}>
                            <Text
                              style={{
                                fontSize: 11.5,
                                fontWeight: '600',
                                color: active ? '#FFFDF9' : '#4A3728',
                              }}>
                              {chip}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <TextInput
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderWidth: 1,
                        borderColor: '#E2D4C4',
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        minHeight: 62,
                        fontSize: 16,
                        color: '#3D2B1F',
                      }}
                      value={itemComment}
                      onChangeText={(txt) => {
                        setItemComment(txt);
                        if (itemReviewError) setItemReviewError(null);
                      }}
                      placeholder="Chia sẻ cảm nhận thật của bạn về mẫu len nhận được..."
                      placeholderTextColor="#9CA3AF"
                      multiline
                      textAlignVertical="top"
                    />

                    {itemReviewError ? (
                      <Text style={{ fontSize: 12, fontWeight: '600', color: COLORS.error }}>
                        ⚠️ {itemReviewError}
                      </Text>
                    ) : null}

                    <TouchableOpacity
                      disabled={itemSubmitting}
                      onPress={async () => {
                        const finalText = [
                          itemSelectedTags.join(', '),
                          itemComment.trim(),
                        ]
                          .filter(Boolean)
                          .join(' — ');
                        if (finalText.length < 2) {
                          setItemReviewError(
                            'Vui lòng chọn ít nhất 1 gợi ý hoặc nhập vài chữ cảm nhận nhé!'
                          );
                          return;
                        }
                        setItemReviewError(null);
                        setItemSubmitting(true);
                        try {
                          const reviewerName =
                            order.shippingAddress?.fullName ||
                            user?.name ||
                            'Khách đã mua';
                          const reviewerEmail =
                            order.shippingAddress?.email ||
                            user?.email ||
                            order.userId ||
                            'customer';
                          const targetBaseIds = new Set<string>();
                          for (const ordIt of order.items) {
                            const bId = String(
                              ordIt.product.baseProductId || ordIt.product.id || ''
                            )
                              .split('__')[0]
                              .trim();
                            if (bId && !bId.startsWith('combo_')) {
                              targetBaseIds.add(bId);
                            }
                            const s1 = String(ordIt.product.comboSlot1Id || '')
                              .split('__')[0]
                              .trim();
                            const s2 = String(ordIt.product.comboSlot2Id || '')
                              .split('__')[0]
                              .trim();
                            if (s1) targetBaseIds.add(s1);
                            if (s2) targetBaseIds.add(s2);
                          }
                          let idxSeq = 0;
                          for (const bId of targetBaseIds) {
                            idxSeq += 1;
                            addReview(bId, {
                              id: `rev_direct_${order.id}_${bId}_${idxSeq}`,
                              userId: reviewerEmail,
                              userName: reviewerName,
                              rating: itemRating,
                              comment: finalText,
                              date: new Date().toISOString(),
                            });
                          }
                          addShopReview({
                            id: `shop_rev_direct_${order.id}`,
                            userId: reviewerEmail,
                            userName: reviewerName,
                            rating: itemRating,
                            comment: finalText,
                            date: new Date().toISOString(),
                          });
                          const nextDone = { ...reviewedItemIds, __order_all__: true };
                          setReviewedItemIds(nextDone);
                          try {
                            if (typeof window !== 'undefined' && window.localStorage) {
                              window.localStorage.setItem(
                                `tcl_reviewed_items_${order.id}`,
                                JSON.stringify(nextDone)
                              );
                            }
                          } catch {
                            // ignore
                          }
                        } finally {
                          setItemSubmitting(false);
                        }
                      }}
                      activeOpacity={0.85}
                      style={{
                        alignSelf: 'flex-start',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 7,
                        backgroundColor: '#5C4033',
                        paddingHorizontal: 16,
                        paddingVertical: 10,
                        borderRadius: 10,
                        opacity: itemSubmitting ? 0.7 : 1,
                      }}>
                      {itemSubmitting ? (
                        <ActivityIndicator size="small" color="#FFFDF9" />
                      ) : (
                        <Star size={14} color="#FFFDF9" fill="#FFFDF9" />
                      )}
                      <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFDF9' }}>
                        {itemSubmitting ? 'Đang gửi đánh giá...' : 'Gửi đánh giá sản phẩm'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* ================= MỤC 1: STORY / VIDEO KHUI HÀNG + LINK WEB -> GÓI QUÀ 60.000₫ (-25K + 1 SP 35K) ================= */}
              <View
                style={{
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                  borderRadius: 14,
                  padding: 13,
                  gap: 10,
                }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      flex: 1,
                      minWidth: 180,
                    }}>
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        backgroundColor: '#FFF1EE',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Video size={15} color="#EE4D2D" />
                    </View>
                    <Text
                      style={{
                        fontSize: 13.5,
                        fontWeight: '800',
                        color: '#0F172A',
                        flex: 1,
                        lineHeight: 18,
                      }}>
                      Mục 1: Đăng Video / Story Khui Hàng (FB, IG, TikTok)
                    </Text>
                  </View>
                  <View
                    style={{
                      backgroundColor: '#FFF1EE',
                      borderWidth: 1,
                      borderColor: '#FFCCC2',
                      paddingHorizontal: 9,
                      paddingVertical: 3.5,
                      borderRadius: 6,
                    }}>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '800',
                        color: '#EE4D2D',
                      }}>
                      🎁 Gói Quà 60.000₫ (-25k + 1 SP 35k)
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    backgroundColor: '#F8FAFC',
                    borderRadius: 10,
                    padding: 10,
                    borderWidth: 1,
                    borderColor: '#F1F5F9',
                    gap: 6,
                  }}>
                  <Text
                    style={{
                      fontSize: 12,
                      color: '#334155',
                      lineHeight: 18,
                    }}>
                    • <Text style={{ fontWeight: '700', color: '#0F172A' }}>Điều kiện:</Text>{' '}
                    Đăng Story hoặc Bài viết video khui hàng lên Facebook, Instagram hoặc TikTok kèm tên Tiệm & gắn link web chính thức:
                  </Text>

                  {/* 1-Tap Copy Real Website Link Box */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8,
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: '#E2E8F0',
                      borderRadius: 9,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                    }}>
                    <Text
                      selectable
                      style={{
                        flex: 1,
                        minWidth: 160,
                        fontSize: 12.5,
                        fontWeight: '800',
                        color: '#EE4D2D',
                      }}
                      numberOfLines={1}>
                      https://www.tiemcuonlen.shop
                    </Text>
                    <TouchableOpacity
                      onPress={() =>
                        handleCopy(
                          'https://www.tiemcuonlen.shop',
                          'mission_web_url'
                        )
                      }
                      activeOpacity={0.85}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        backgroundColor:
                          copiedKey === 'mission_web_url' ? '#ECFDF5' : '#FFF1EE',
                        borderWidth: 1,
                        borderColor:
                          copiedKey === 'mission_web_url' ? '#A7F3D0' : '#FFCCC2',
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 7,
                      }}>
                      {copiedKey === 'mission_web_url' ? (
                        <Check size={13} color="#059669" />
                      ) : (
                        <Copy size={12.5} color="#EE4D2D" />
                      )}
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '800',
                          color:
                            copiedKey === 'mission_web_url' ? '#059669' : '#EE4D2D',
                        }}>
                        {copiedKey === 'mission_web_url'
                          ? 'Đã chép link!'
                          : 'Chép link web'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text
                    style={{
                      fontSize: 12,
                      color: '#334155',
                      lineHeight: 18,
                    }}>
                    • <Text style={{ fontWeight: '700', color: '#0F172A' }}>Quyền lợi:</Text>{' '}
                    Nhận mã riêng vừa{' '}
                    <Text style={{ fontWeight: '700', color: '#EE4D2D' }}>
                      Giảm 25.000₫
                    </Text>{' '}
                    vừa được{' '}
                    <Text style={{ fontWeight: '700', color: '#0F172A' }}>
                      chọn tặng 01 sản phẩm 35.000₫ miễn phí (0₫)
                    </Text>{' '}
                    cho đơn mua lẻ tiếp theo từ 159.000₫.
                  </Text>
                </View>

                {videoSubmitted ? (
                  <View
                    style={{
                      backgroundColor: '#ECFDF5',
                      borderWidth: 1,
                      borderColor: '#A7F3D0',
                      borderRadius: 10,
                      padding: 11,
                      gap: 8,
                    }}>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: '#065F46',
                        lineHeight: 18,
                      }}>
                      ✅ Đã gửi ảnh minh chứng vào khung Chat. Tiệm đang kiểm tra và cấp mã Gói Quà 60.000₫ cho bạn ngay trong Chat.
                    </Text>
                    <TouchableOpacity
                      onPress={() => openChat()}
                      activeOpacity={0.85}
                      style={{
                        alignSelf: 'flex-start',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: '#059669',
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 8,
                      }}>
                      <MessageCircle size={13.5} color="#FFFFFF" />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: '#FFFFFF',
                        }}>
                        Mở khung Chat nhận mã Quà 60.000₫
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    <TextInput
                      style={{
                        backgroundColor: '#F8FAFC',
                        borderWidth: 1,
                        borderColor: '#CBD5E1',
                        borderRadius: 10,
                        paddingHorizontal: 11,
                        paddingVertical: 9,
                        fontSize: 16,
                        color: '#0F172A',
                        minWidth: 0,
                      }}
                      value={videoPostUrl}
                      onChangeText={setVideoPostUrl}
                      placeholder="Link bài đăng / Story (tùy chọn)..."
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="none"
                    />

                    {/* Upload Screenshot Proof */}
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}>
                      <TouchableOpacity
                        onPress={() =>
                          void handlePickProofScreenshot('video_unbox_25k')
                        }
                        activeOpacity={0.85}
                        style={{
                          flex: 1,
                          minWidth: 200,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 7,
                          backgroundColor: '#F8FAFC',
                          borderWidth: 1,
                          borderStyle: 'dashed',
                          borderColor: '#94A3B8',
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          borderRadius: 10,
                        }}>
                        <Camera size={15} color="#334155" />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: '#334155',
                          }}
                          numberOfLines={1}>
                          {videoProofImg
                            ? 'Đổi ảnh màn hình khác'
                            : 'Tải ảnh màn hình Story / Bài đăng'}
                        </Text>
                      </TouchableOpacity>

                      {videoProofImg && (
                        <View
                          style={{
                            position: 'relative',
                            width: 56,
                            height: 56,
                            borderRadius: 8,
                            overflow: 'hidden',
                            borderWidth: 1,
                            borderColor: '#CBD5E1',
                          }}>
                          {Platform.OS === 'web' ? (
                            React.createElement('img', {
                              src: videoProofImg,
                              alt: 'Preview Video Proof',
                              style: {
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                              },
                            })
                          ) : (
                            <Image
                              source={{ uri: videoProofImg }}
                              style={{
                                width: '100%',
                                height: '100%',
                              }}
                            />
                          )}
                          <TouchableOpacity
                            onPress={() => setVideoProofImg(null)}
                            style={{
                              position: 'absolute',
                              top: 2,
                              right: 2,
                              backgroundColor: 'rgba(15,23,42,0.7)',
                              borderRadius: 10,
                              padding: 2,
                            }}>
                            <X size={11} color="#FFFFFF" />
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>

                    {videoError ? (
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '700',
                          color: '#DC2626',
                        }}>
                        ⚠️ {videoError}
                      </Text>
                    ) : null}

                    <TouchableOpacity
                      style={{
                        backgroundColor: '#EE4D2D',
                        borderRadius: 10,
                        paddingVertical: 11,
                        paddingHorizontal: 14,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      disabled={videoSubmitting}
                      onPress={() => handleSubmitMissionProof('video_unbox_25k')}
                      activeOpacity={0.85}>
                      {videoSubmitting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text
                          style={{
                            color: '#FFFFFF',
                            fontSize: 13,
                            fontWeight: '800',
                            textAlign: 'center',
                          }}>
                          Gửi minh chứng nhận Gói Quà 60.000₫
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* ================= MỤC 2: FOLLOW FANPAGE FB + SHARE CÔNG KHAI -> VOUCHER -15.000₫ ================= */}
              <View
                style={{
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                  borderRadius: 14,
                  padding: 13,
                  gap: 10,
                }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      flex: 1,
                      minWidth: 180,
                    }}>
                    <View
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        backgroundColor: '#FFF7ED',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Share2 size={15} color="#EA580C" />
                    </View>
                    <Text
                      style={{
                        fontSize: 13.5,
                        fontWeight: '800',
                        color: '#0F172A',
                        flex: 1,
                        lineHeight: 18,
                      }}>
                      Mục 2: Follow Fanpage FB & Chia Sẻ Bài Công Khai
                    </Text>
                  </View>
                  <View
                    style={{
                      backgroundColor: '#FFF7ED',
                      borderWidth: 1,
                      borderColor: '#FED7AA',
                      paddingHorizontal: 9,
                      paddingVertical: 3.5,
                      borderRadius: 6,
                    }}>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '800',
                        color: '#EA580C',
                      }}>
                      🎟️ Tặng Mã -15.000₫
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    backgroundColor: '#F8FAFC',
                    borderRadius: 10,
                    padding: 10,
                    borderWidth: 1,
                    borderColor: '#F1F5F9',
                    gap: 6,
                  }}>
                  <Text
                    style={{
                      fontSize: 12,
                      color: '#334155',
                      lineHeight: 18,
                    }}>
                    • <Text style={{ fontWeight: '700', color: '#0F172A' }}>Điều kiện:</Text>{' '}
                    Theo dõi (Follow){' '}
                    <Text
                      onPress={() =>
                        void Linking.openURL(
                          'https://www.facebook.com/profile.php?id=61596528276081'
                        )
                      }
                      style={{
                        fontWeight: '800',
                        color: '#1877F2',
                        textDecorationLine: 'underline',
                      }}>
                      Fanpage Facebook Tiệm Cuộn Len
                    </Text>{' '}
                    và Chia sẻ (Share) bài viết ở chế độ Công khai.
                  </Text>

                  {/* 1-Tap Open Official Facebook Fanpage Button */}
                  <TouchableOpacity
                    onPress={() =>
                      void Linking.openURL(
                        'https://www.facebook.com/profile.php?id=61596528276081'
                      )
                    }
                    activeOpacity={0.85}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      backgroundColor: '#EFF6FF',
                      borderWidth: 1,
                      borderColor: '#BFDBFE',
                      borderRadius: 9,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                    }}>
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 12,
                        fontWeight: '800',
                        color: '#1D4ED8',
                      }}
                      numberOfLines={1}>
                      🌐 Mở Fanpage Tiệm Cuộn Len trên Facebook
                    </Text>
                    <ExternalLink size={13.5} color="#1D4ED8" />
                  </TouchableOpacity>

                  <Text
                    style={{
                      fontSize: 12,
                      color: '#334155',
                      lineHeight: 18,
                    }}>
                    • <Text style={{ fontWeight: '700', color: '#0F172A' }}>Quyền lợi:</Text>{' '}
                    Tặng mã riêng{' '}
                    <Text style={{ fontWeight: '700', color: '#EA580C' }}>
                      Giảm 15.000₫
                    </Text>{' '}
                    cho đơn mua lẻ từ 119.000₫.
                  </Text>
                </View>

                {fbSubmitted ? (
                  <View
                    style={{
                      backgroundColor: '#ECFDF5',
                      borderWidth: 1,
                      borderColor: '#A7F3D0',
                      borderRadius: 10,
                      padding: 11,
                      gap: 8,
                    }}>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: '#065F46',
                        lineHeight: 18,
                      }}>
                      ✅ Đã gửi ảnh minh chứng Follow & Share vào khung Chat. Tiệm đang kiểm tra và cấp mã -15.000₫ cho bạn ngay trong Chat.
                    </Text>
                    <TouchableOpacity
                      onPress={() => openChat()}
                      activeOpacity={0.85}
                      style={{
                        alignSelf: 'flex-start',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        backgroundColor: '#059669',
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 8,
                      }}>
                      <MessageCircle size={13.5} color="#FFFFFF" />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: '#FFFFFF',
                        }}>
                        Mở khung Chat nhận mã -15.000₫
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    <TextInput
                      style={{
                        backgroundColor: '#F8FAFC',
                        borderWidth: 1,
                        borderColor: '#CBD5E1',
                        borderRadius: 10,
                        paddingHorizontal: 11,
                        paddingVertical: 9,
                        fontSize: 16,
                        color: '#0F172A',
                        minWidth: 0,
                      }}
                      value={fbPostUrl}
                      onChangeText={setFbPostUrl}
                      placeholder="Link bài viết Facebook đã chia sẻ (tùy chọn)..."
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="none"
                    />

                    {/* Upload Screenshot Proof */}
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}>
                      <TouchableOpacity
                        onPress={() =>
                          void handlePickProofScreenshot('fb_follow_share_15k')
                        }
                        activeOpacity={0.85}
                        style={{
                          flex: 1,
                          minWidth: 200,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 7,
                          backgroundColor: '#F8FAFC',
                          borderWidth: 1,
                          borderStyle: 'dashed',
                          borderColor: '#94A3B8',
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          borderRadius: 10,
                        }}>
                        <Camera size={15} color="#334155" />
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: '#334155',
                          }}
                          numberOfLines={1}>
                          {fbProofImg
                            ? 'Đổi ảnh màn hình khác'
                            : 'Tải ảnh màn hình đã Follow & Share'}
                        </Text>
                      </TouchableOpacity>

                      {fbProofImg && (
                        <View
                          style={{
                            position: 'relative',
                            width: 56,
                            height: 56,
                            borderRadius: 8,
                            overflow: 'hidden',
                            borderWidth: 1,
                            borderColor: '#CBD5E1',
                          }}>
                          {Platform.OS === 'web' ? (
                            React.createElement('img', {
                              src: fbProofImg,
                              alt: 'Preview FB Share Proof',
                              style: {
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                              },
                            })
                          ) : (
                            <Image
                              source={{ uri: fbProofImg }}
                              style={{
                                width: '100%',
                                height: '100%',
                              }}
                            />
                          )}
                          <TouchableOpacity
                            onPress={() => setFbProofImg(null)}
                            style={{
                              position: 'absolute',
                              top: 2,
                              right: 2,
                              backgroundColor: 'rgba(15,23,42,0.7)',
                              borderRadius: 10,
                              padding: 2,
                            }}>
                            <X size={11} color="#FFFFFF" />
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>

                    {fbError ? (
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '700',
                          color: '#DC2626',
                        }}>
                        ⚠️ {fbError}
                      </Text>
                    ) : null}

                    <TouchableOpacity
                      style={{
                        backgroundColor: '#2C1E16',
                        borderRadius: 10,
                        paddingVertical: 11,
                        paddingHorizontal: 14,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      disabled={fbSubmitting}
                      onPress={() =>
                        handleSubmitMissionProof('fb_follow_share_15k')
                      }
                      activeOpacity={0.85}>
                      {fbSubmitting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text
                          style={{
                            color: '#FFFFFF',
                            fontSize: 13,
                            fontWeight: '800',
                            textAlign: 'center',
                          }}>
                          Gửi minh chứng nhận Mã -15.000₫
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>
          )}

          <View style={{ height: 110 }} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.cream },
  scroll: { flex: 1 },
  container: { width: '100%', maxWidth: 840, alignSelf: 'center' },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 120,
  },
  notFoundText: { fontSize: 18, fontWeight: '600', color: COLORS.mediumText },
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
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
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
  section: {
    backgroundColor: '#FFFDF9',
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5D6C5',
    ...SHADOWS.small,
  },
  sectionMobile: {
    marginHorizontal: 12,
    padding: 14,
  },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: COLORS.mediumText },
  sectionValue: { fontSize: 14, fontWeight: '800', color: '#3D2B1F' },
  sectionSub: { fontSize: 13, color: COLORS.mediumText, fontWeight: '600' },

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  statusDot: { width: 9, height: 9, borderRadius: 5 },
  statusText: { fontSize: 13.5, fontWeight: '800' },
  statusActionsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  payNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#3D2B1F',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  payNowText: { fontSize: 12.5, fontWeight: '800', color: '#FAF5EE' },
  updateStatusBtn: {
    backgroundColor: '#D8C3AD',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#C4AA90',
  },
  updateStatusText: { fontSize: 12.5, fontWeight: '800', color: '#3D2B1F' },

  /* 4-Step Visual Timeline */
  timelineBox: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F0E6D8',
  },
  timelineStepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  timelineIndicatorCol: {
    alignItems: 'center',
    width: 22,
  },
  timelineDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F3ECE2',
    borderWidth: 1.5,
    borderColor: '#D8C3AD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineDotDone: {
    backgroundColor: '#6BAF5C',
    borderColor: '#6BAF5C',
  },
  timelineDotCurrent: {
    backgroundColor: '#3D2B1F',
    borderColor: '#3D2B1F',
  },
  timelineConnector: {
    width: 2,
    height: 20,
    backgroundColor: '#E5D6C5',
    marginVertical: 2,
  },
  timelineConnectorDone: {
    backgroundColor: '#6BAF5C',
  },
  timelineTextCol: {
    flex: 1,
    paddingBottom: 10,
  },
  timelineTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.mediumText,
  },
  timelineTitleDone: {
    color: '#3D2B1F',
  },
  timelineTitleCurrent: {
    fontWeight: '900',
    color: '#3D2B1F',
  },
  timelineDesc: {
    fontSize: 12,
    color: COLORS.lightText,
    marginTop: 1,
  },

  /* Shipping & Waybill Section */
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionHeaderMainTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#3D2B1F',
  },
  methodPill: {
    backgroundColor: '#F3ECE2',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  methodPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#5C4332',
  },
  recipientBox: {
    backgroundColor: '#FAF6F0',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#EAE0D3',
    gap: 7,
  },
  recipientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  recipientRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  recipientName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#3D2B1F',
  },
  recipientSub: {
    fontSize: 13,
    color: '#5C4738',
    lineHeight: 18,
    fontWeight: '600',
  },
  miniCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFE6DA',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  miniCopyText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3D2B1F',
  },
  codAlertBox: {
    marginTop: 4,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  codAlertBoxPaid: {
    backgroundColor: '#EAF6E8',
    borderColor: '#B8DFB2',
  },
  codAlertTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#B45309',
  },
  codAlertTitlePaid: {
    color: '#2E7D32',
  },

  /* Client Tracking View */
  clientTrackingWrap: {
    marginTop: 12,
  },
  liveTrackingCard: {
    backgroundColor: '#F3FAF2',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#B8DFB2',
    gap: 10,
  },
  liveTrackingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  liveTrackingLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2E7D32',
    letterSpacing: 0.4,
  },
  liveTrackingCode: {
    fontSize: 15,
    fontWeight: '900',
    color: '#1E4620',
    marginTop: 2,
  },
  copyCodePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFDF9',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#B8DFB2',
  },
  copyCodePillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#3D2B1F',
  },
  openTrackingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2E7D32',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  openTrackingBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFDF9',
  },
  pendingTrackingBanner: {
    backgroundColor: '#FAF3E8',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E8D8C3',
  },
  pendingTrackingText: {
    fontSize: 12.5,
    color: '#5C4033',
    lineHeight: 18,
    fontWeight: '600',
  },

  /* Admin Shipping Toolkit */
  adminShippingToolkit: {
    marginTop: 12,
    gap: 10,
  },
  copyFullSlipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#3D2B1F',
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  copyFullSlipBtnDone: {
    backgroundColor: '#EAF6E8',
    borderWidth: 1,
    borderColor: '#B8DFB2',
  },
  copyFullSlipText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FAF5EE',
    textAlign: 'center',
    flexShrink: 1,
  },
  portalRow: {
    gap: 6,
  },
  portalHint: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.mediumText,
  },
  portalPillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  portalChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3ECE2',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#DFCBB5',
  },
  portalChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#3D2B1F',
  },
  toolkitDivider: {
    height: 1,
    backgroundColor: '#F0E6D8',
    marginVertical: 4,
  },
  toolkitStepTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#3D2B1F',
  },
  carrierChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  carrierChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#FAF6F0',
    borderWidth: 1,
    borderColor: '#E5D6C5',
  },
  carrierChipActive: {
    backgroundColor: '#3D2B1F',
    borderColor: '#3D2B1F',
  },
  carrierChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5C4738',
  },
  carrierChipTextActive: {
    color: '#FAF5EE',
  },
  trackingInput: {
    backgroundColor: '#FAF6F0',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DFCBB5',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#3D2B1F',
    minWidth: 0,
  },
  saveTrackingActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  saveAndShipBtn: {
    flex: 1,
    minWidth: 210,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#5C4033',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  saveAndShipBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFDF9',
  },
  testTrackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F3ECE2',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#DFCBB5',
  },
  testTrackBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#3D2B1F',
  },
  savedNoticeText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#2E7D32',
    marginTop: 2,
  },

  /* Items & Totals */
  itemBlockWrap: {
    borderBottomWidth: 1,
    borderBottomColor: '#F0E6D8',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
  },
  rateItemBtn: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  rateItemBtnDone: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
  },
  rateItemBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#B45309',
  },
  rateItemBtnTextDone: {
    color: '#047857',
  },
  inlineReviewBox: {
    backgroundColor: '#FAF5EE',
    borderWidth: 1,
    borderColor: '#E5D5C3',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    gap: 8,
  },
  starsPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  starsPickerLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#3D2B1F',
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inlineReviewInput: {
    backgroundColor: '#FFFDF9',
    borderWidth: 1,
    borderColor: '#DFCBB5',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#2C1E14',
    minHeight: 56,
    textAlignVertical: 'top',
  },
  submitInlineReviewBtn: {
    backgroundColor: '#3D2B1F',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  submitInlineReviewText: {
    color: '#FFFDF9',
    fontSize: 13,
    fontWeight: '800',
  },
  shopReviewedBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 12,
  },
  shopReviewedText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#065F46',
    lineHeight: 19,
  },
  itemIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#F3ECE2',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemProductImage: {
    width: 44,
    height: 44,
  },
  itemInfo: { flex: 1, minWidth: 0 },
  itemName: { fontSize: 14, fontWeight: '700', color: '#3D2B1F' },
  itemMeta: { fontSize: 12, color: COLORS.mediumText, marginTop: 2 },
  itemTotal: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  metaLineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    gap: 8,
  },
  totalDivider: {
    height: 1,
    backgroundColor: '#F0E6D8',
    marginVertical: 8,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: { fontSize: 16, fontWeight: '800', color: '#3D2B1F' },
  totalValue: { fontSize: 21, fontWeight: '900', color: COLORS.primary },
});
