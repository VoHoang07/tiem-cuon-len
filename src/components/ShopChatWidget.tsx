import { COLORS, SHADOWS } from '@/constants/theme';
import { useAuth } from '@/store/AuthContext';
import { useChat } from '@/store/ChatContext';
import { useShop } from '@/store/ShopContext';
import { ChatMessage, PingedProduct } from '@/types/chat';
import {
    getChatNotificationPermission,
    playChatNotificationChime,
    requestChatNotificationPermission,
    showSystemChatNotification,
} from '@/utils/chatNotifier';
import { validateRealCustomerEmail } from '@/utils/contactTrustValidator';
import { formatVND } from '@/utils/formatCurrency';
import { getCategoryEmoji } from '@/utils/getCategoryEmoji';
import {
    issuePersonalVoucherAsAdmin,
    savePersonalVoucherToWallet,
} from '@/utils/promoEngine';
import {
    recordSecurityAudit,
    rememberVisitorKnownIdentity,
} from '@/utils/securityGuard';
import * as Clipboard from 'expo-clipboard';
import { usePathname, useRouter } from 'expo-router';
import {
    Check,
    CheckCheck,
    Copy,
    ExternalLink,
    Gift,
    MessageCircle,
    Search,
    Send,
    Tag,
    Trash2,
    X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    KeyboardAvoidingView,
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

const CLIENT_QUICK_PROMPTS = [
  'Mẫu này còn sẵn không shop?',
  'Đặt làm theo màu riêng được không?',
  'Cho mình đặt mua mẫu này nhé!',
];

const ADMIN_QUICK_REPLIES = [
  '🚀 Phí ship Giao trong ngày (TP.HCM) qua địa chỉ bạn là 25k nhé, bạn bấm Đồng ý để thanh toán nha!',
  '🚀 Phí ship Giao trong ngày (TP.HCM) qua mình là 35k nhé, bạn bấm Đồng ý để thanh toán nha!',
  '🚀 Phí ship Giao trong ngày (TP.HCM) qua mình là 45k nhé, bạn bấm Đồng ý để thanh toán nha!',
  'Dạ mẫu này tiệm đang sẵn hàng ạ 🧶',
  'Tiệm nhận đan theo màu bạn chọn nhé!',
  'Bạn nhắn SĐT & địa chỉ để tiệm lên đơn nha!',
];

export function ShopChatWidget() {
  const router = useRouter();
  const pathname = usePathname();
  const {
    isOpen,
    setIsOpen,
    pendingProduct,
    setPendingProduct,
    sendMessage,
    conversations,
    myMessages,
    activeConversationId,
    setActiveConversationId,
    markConversationRead,
    deleteConversation,
    deleteMessage,
    unreadCount,
    customerNotifyEmail,
    saveCustomerNotifyEmail,
    } = useChat();
    const { products } = useShop();
    const { user, role } = useAuth();
    const isAdmin = role === 'admin';

    const { width: rawWindowWidth } = useWindowDimensions();
    const windowWidth =
    rawWindowWidth > 0
      ? rawWindowWidth
      : typeof window !== 'undefined' && window.innerWidth > 0
      ? window.innerWidth
      : 1024;
    const isMobile = windowWidth < 640;

    const [inputText, setInputText] = useState('');
    const [showProductPicker, setShowProductPicker] = useState(false);
    const [pickerSearch, setPickerSearch] = useState('');
    const [guestEmailDraft, setGuestEmailDraft] = useState('');
    const [guestEmailError, setGuestEmailError] = useState<string | null>(null);
    const [isEditingGuestEmail, setIsEditingGuestEmail] = useState(false);
    const [notifPerm, setNotifPerm] = useState<string>(() =>
      getChatNotificationPermission()
    );
    const [issuingProofMsgId, setIssuingProofMsgId] = useState<string | null>(
      null
    );
    const [copiedVoucherCode, setCopiedVoucherCode] = useState<string | null>(
      null
    );
    const [zoomedProofUri, setZoomedProofUri] = useState<string | null>(null);

    useEffect(() => {
      if (isOpen) {
        setNotifPerm(getChatNotificationPermission());
        setGuestEmailDraft(customerNotifyEmail || '');
        setGuestEmailError(null);
        if (!isAdmin) {
          void recordSecurityAudit({
            eventType: 'CHAT_OPENED',
            severity: 'INFO',
            method: 'OPEN_CHAT',
            userEmail: customerNotifyEmail || user?.email,
            userId: user?.id,
            customerName: user?.name,
            isAdminActor: false,
            dedupeKey: `chat_open_${pendingProduct?.id || 'general'}`,
            dedupeWindowMs: 60_000,
            details: pendingProduct
              ? {
                  productId: pendingProduct.id,
                  productName: pendingProduct.name,
                  price: pendingProduct.price,
                }
              : {},
          });
        }
      }
    }, [isOpen, customerNotifyEmail, isAdmin, pendingProduct?.id]);

    const handleSaveGuestEmail = () => {
      const check = validateRealCustomerEmail(guestEmailDraft);
      if (!check.valid) {
        if (check.suggestion) {
          setGuestEmailDraft(check.suggestion);
        }
        setGuestEmailError(
          check.error || 'Vui lòng nhập đúng Gmail thật để nhận thông báo.'
        );
        return;
      }
      setGuestEmailError(null);
      saveCustomerNotifyEmail(check.normalized);
      rememberVisitorKnownIdentity({ email: check.normalized });
      setIsEditingGuestEmail(false);
      playChatNotificationChime();
    };

    const handleEnableBrowserNotify = async () => {
    const ok = await requestChatNotificationPermission();
    setNotifPerm(getChatNotificationPermission());
    if (ok) {
      playChatNotificationChime();
      void showSystemChatNotification({
        title: isAdmin
          ? '🔔 Đã bật thông báo tin nhắn Tiệm Cuộn Len!'
          : '🔔 Đã bật chuông báo phản hồi từ Tiệm Cuộn Len!',
        body: isAdmin
          ? 'Khi khách nhắn tin, máy sẽ đổ chuông & hiện thông báo, đồng thời bắn Email về cả 2 Gmail chủ shop khi tắt web.'
          : 'Khi Tiệm trả lời tin nhắn, máy của bạn sẽ đổ chuông & hiện thông báo ngay!',
        conversationId: 'test_notify',
      });
    }
    };

  const scrollRef = useRef<ScrollView | null>(null);

  // Deduplicate products for picker only when picker is open
  const uniqueProducts = useMemo(() => {
    if (!isOpen || !showProductPicker) return [];
    const seen = new Set<string>();
    return products.filter((p) => {
      const k = p.name.trim().toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [products, isOpen, showProductPicker]);

  const filteredPickerProducts = useMemo(() => {
    if (!pickerSearch.trim()) return uniqueProducts;
    const q = pickerSearch.toLowerCase();
    return uniqueProducts.filter((p) => p.name.toLowerCase().includes(q));
  }, [uniqueProducts, pickerSearch]);

  // Resolve product thumbnail dynamically from loaded products so chat payload stays tiny
  const resolveProductImage = useCallback(
    (pinged?: PingedProduct | null) => {
      if (!pinged) return null;
      if (pinged.image && (typeof pinged.image !== 'string' || pinged.image.length > 0)) {
        return pinged.image;
      }
      const match = products.find(
        (p) =>
          p.id === pinged.id ||
          p.name.trim().toLowerCase() === pinged.name.trim().toLowerCase()
      );
      return match?.image ?? null;
    },
    [products]
  );

  const activeAdminConversation = useMemo(() => {
    if (!isAdmin) return null;
    return (
      conversations.find((c) => c.conversationId === activeConversationId) ??
      conversations[0] ??
      null
    );
  }, [isAdmin, conversations, activeConversationId]);

  const displayedMessages: ChatMessage[] = useMemo(() => {
    if (isAdmin) {
      return activeAdminConversation ? activeAdminConversation.messages : [];
    }
    return myMessages;
  }, [isAdmin, activeAdminConversation, myMessages]);

  const hasExpressInquiry = useMemo(() => {
    return displayedMessages.some(
      (m) =>
        m.text.includes('Giao trong ngày') ||
        m.text.includes('giao trong ngày') ||
        m.text.includes('Hỏa Tốc') ||
        m.text.includes('hỏa tốc')
    );
  }, [displayedMessages]);

  // Show quick suggestion chips when starting out, when a product is pinged, or when Admin replies to Express inquiry
  const showQuickChips = useMemo(() => {
    if (showProductPicker) return false;
    if (pendingProduct) return true;
    if (isAdmin && hasExpressInquiry) return true;
    return displayedMessages.length <= 2;
  }, [showProductPicker, pendingProduct, isAdmin, hasExpressInquiry, displayedMessages.length]);

  const approvedProofKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const m of displayedMessages) {
      if (m.issuedVoucher?.missionType) {
        keys.add(m.issuedVoucher.missionType);
      }
    }
    return keys;
  }, [displayedMessages]);

  // Auto-scroll to bottom when messages change or chat opens
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen, displayedMessages.length, pendingProduct, activeAdminConversation?.conversationId]);

  // Hide widget on login/register and any /admin/* routes, and hide floating launcher on checkout/payment/cart/admin screens when closed
  const normalizedRoute = pathname.replace(/^\//, '');
  const isAdminRoute =
    normalizedRoute === 'admin' ||
    normalizedRoute.startsWith('admin/') ||
    normalizedRoute === 'manage-products' ||
    normalizedRoute === 'add-product' ||
    normalizedRoute.startsWith('edit-product/') ||
    normalizedRoute === 'payment-methods' ||
    (isAdmin && normalizedRoute === 'privacy');

  if (
    normalizedRoute === 'login' ||
    normalizedRoute === 'register' ||
    normalizedRoute === 'admin' ||
    normalizedRoute.startsWith('admin/')
  ) {
    return null;
  }

  // Completely hide floating chat bubble on Admin routes so it never covers admin controls or text
  if (!isOpen && isAdminRoute) {
    return null;
  }

  const hideFloatingLauncherOnRoute =
    normalizedRoute === 'checkout' ||
    normalizedRoute === 'cart' ||
    normalizedRoute.startsWith('orders/') ||
    normalizedRoute.startsWith('payment/') ||
    normalizedRoute.startsWith('product/') ||
    normalizedRoute.startsWith('addresses/') ||
    normalizedRoute.startsWith('profile/');

  if (!isOpen && hideFloatingLauncherOnRoute) {
    return null;
  }

  const handleSend = () => {
    if (!inputText.trim() && !pendingProduct) return;
    if (!isAdmin) {
      void recordSecurityAudit({
        eventType: 'CHAT_MESSAGE_SENT',
        severity: 'INFO',
        method: 'SEND_CHAT',
        userEmail: customerNotifyEmail || user?.email,
        userId: user?.id,
        customerName: user?.name,
        isAdminActor: false,
        details: {
          preview: inputText.trim().slice(0, 70),
          productName: pendingProduct?.name || undefined,
          customerEmail: customerNotifyEmail || user?.email || undefined,
        },
      });
    }
    sendMessage(
      inputText,
      pendingProduct,
      isAdmin ? activeAdminConversation?.conversationId : undefined
    );
    setInputText('');
    setShowProductPicker(false);
  };

  const handleQuickPrompt = (promptText: string) => {
    if (!isAdmin) {
      void recordSecurityAudit({
        eventType: 'CHAT_MESSAGE_SENT',
        severity: 'INFO',
        method: 'QUICK_CHAT',
        userEmail: customerNotifyEmail || user?.email,
        userId: user?.id,
        customerName: user?.name,
        isAdminActor: false,
        details: {
          preview: promptText.slice(0, 70),
          productName: pendingProduct?.name || undefined,
          customerEmail: customerNotifyEmail || user?.email || undefined,
        },
      });
    }
    sendMessage(
      promptText,
      pendingProduct,
      isAdmin ? activeAdminConversation?.conversationId : undefined
    );
    setShowProductPicker(false);
  };

  const handleSelectProductToPing = (p: (typeof products)[number]) => {
    setPendingProduct({
      id: p.id,
      name: p.name,
      price: p.price,
      image: typeof p.image === 'string' && p.image.length < 500 ? p.image : null,
      category: p.category,
    });
    setShowProductPicker(false);
  };

  const handleNavigateToProduct = (productId: string) => {
    setIsOpen(false);
    router.push(`/product/${productId}`);
  };

  const formatTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const handleApproveAndIssueVoucher = async (msg: ChatMessage) => {
    const proof = msg.voucherProof;
    if (!proof || !isAdmin || issuingProofMsgId) return;

    const conv = activeAdminConversation;
    const targetUserId =
      proof.userId ||
      (conv && !conv.conversationId.startsWith('guest_')
        ? conv.conversationId
        : '');
    const targetEmail =
      proof.customerEmail || conv?.customerEmail || msg.customerEmail || '';
    const targetCustomerName =
      proof.customerName || conv?.customerName || msg.customerName || 'Khách hàng';

    setIssuingProofMsgId(msg.id);
    const res = await issuePersonalVoucherAsAdmin({
      missionType: proof.missionType,
      targetUserId,
      targetEmail,
      targetCustomerName,
      targetOrderId: proof.orderId,
    });
    setIssuingProofMsgId(null);

    if (!res.ok || !res.code) {
      Alert.alert(
        'Không thể tạo mã',
        res.error || 'Vui lòng kiểm tra lại kết nối hoặc đăng nhập Admin.'
      );
      return;
    }

    const discount = res.discountAmount || (proof.missionType === 'video_unbox_25k' ? 25000 : 15000);
    const minSub = res.minRetailSubtotal || (proof.missionType === 'video_unbox_25k' ? 159000 : 119000);
    const isVideoGift = proof.missionType === 'video_unbox_25k';
    const missionLabel = isVideoGift
      ? 'Quay Video / Story khui hàng (FB/IG/TikTok) gắn link web'
      : 'Follow Fanpage FB + Share bài công khai';

    const replyText = isVideoGift
      ? `🎉 Cảm ơn bạn đã đánh giá 5★ và gửi minh chứng "${missionLabel}"!\n🎁 Mã Gói Quà 60.000₫ độc quyền gắn riêng cho tài khoản của bạn là: ${res.code}\n• Đặc quyền 1: Giảm trực tiếp ${formatVND(
          discount
        )}\n• Đặc quyền 2: Tự chọn thêm 01 sản phẩm giá 35.000₫ (Móc khóa / Kẹp tóc) của Tiệm miễn phí 0₫ ngay tại Giỏ hàng (áp dụng đơn mua lẻ từ ${formatVND(
          minSub
        )}, dùng 1 lần). Bạn bấm "Lưu vào Ví" bên dưới nhé!`
      : `🎉 Cảm ơn bạn đã đánh giá 5★ và gửi minh chứng "${missionLabel}"!\n🎁 Mã Voucher độc quyền gắn riêng cho tài khoản của bạn là: ${res.code} (Giảm ${formatVND(
          discount
        )} cho đơn mua lẻ từ ${formatVND(
          minSub
        )}, dùng 1 lần, không áp chồng Combo). Bạn bấm nút "Lưu vào Ví" bên dưới nhé!`;

    sendMessage(replyText, null, conv?.conversationId, {
      issuedVoucher: {
        code: res.code,
        missionType: proof.missionType,
        discountAmount: discount,
        minRetailSubtotal: minSub,
        title: res.title || missionLabel,
      },
    });
  };

  const handleSaveIssuedVoucher = async (
    issued: NonNullable<ChatMessage['issuedVoucher']>
  ) => {
    savePersonalVoucherToWallet({
      code: issued.code,
      discountAmount: issued.discountAmount,
      minRetailSubtotal: issued.minRetailSubtotal,
      title: issued.title,
    });
    try {
      await Clipboard.setStringAsync(issued.code);
    } catch {
      // ignore
    }
    setCopiedVoucherCode(issued.code);
    setTimeout(() => {
      setCopiedVoucherCode((prev) => (prev === issued.code ? null : prev));
    }, 2800);
  };

  const pendingThumb = resolveProductImage(pendingProduct);

  return (
    <View
      style={[
        styles.rootOverlay,
        isMobile
          ? isOpen
            ? styles.rootOverlayMobileOpen
            : styles.rootOverlayMobileClosed
          : styles.rootOverlayDesktop,
      ]}
      pointerEvents="box-none">
      {isOpen ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.chatWindow,
            isMobile ? styles.chatWindowMobile : styles.chatWindowDesktop,
          ]}>
          {/* Clean Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarEmoji}>{isAdmin ? '💬' : '🧶'}</Text>
                <View style={styles.onlineDot} />
              </View>

              <View style={styles.headerTitleWrap}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {isAdmin
                    ? activeAdminConversation
                      ? `Khách: ${activeAdminConversation.customerName}`
                      : 'Hộp thư khách hàng'
                    : 'Tiệm Cuộn Len'}
                </Text>
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {isAdmin
                    ? conversations.length > 0
                      ? `${conversations.length} cuộc trò chuyện đang hoạt động`
                      : 'Đang chờ tin nhắn từ khách hàng'
                    : 'Đang trực tuyến • Tư vấn & đặt mẫu'}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {notifPerm !== 'unsupported' && (
                <TouchableOpacity
                  onPress={() => void handleEnableBrowserNotify()}
                  activeOpacity={0.8}
                  style={{
                    backgroundColor:
                      notifPerm === 'granted' ? '#DCFCE7' : '#FEF3C7',
                    borderWidth: 1,
                    borderColor:
                      notifPerm === 'granted' ? '#86EFAC' : '#F59E0B',
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                  }}>
                  <Text
                    style={{
                      fontSize: 10.5,
                      fontWeight: '800',
                      color: notifPerm === 'granted' ? '#166534' : '#92400E',
                    }}>
                    {notifPerm === 'granted'
                      ? isAdmin
                        ? '🔔 Chuông + 2 Gmail Bật'
                        : '🔔 Đã bật chuông'
                      : '🔔 Bật chuông báo'}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setIsOpen(false)}
                activeOpacity={0.75}>
                <X size={18} color="#3D2B1F" />
              </TouchableOpacity>
            </View>
            </View>

            {/* Customer Offline Email Notification Bar (or Admin Customer Email Status) */}
            {!isAdmin ? (
            customerNotifyEmail && !isEditingGuestEmail ? (
              <View
                style={{
                  backgroundColor: '#ECFDF5',
                  borderBottomWidth: 1,
                  borderBottomColor: '#A7F3D0',
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}>
                <Text
                  style={{
                    flex: 1,
                    fontSize: 11,
                    fontWeight: '700',
                    color: '#065F46',
                  }}
                  numberOfLines={1}>
                  📩 Sẽ báo về {customerNotifyEmail} khi Tiệm trả lời (kể cả khi thoát web)
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setGuestEmailDraft(customerNotifyEmail);
                    setIsEditingGuestEmail(true);
                  }}
                  activeOpacity={0.8}>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '800',
                      color: '#047857',
                      textDecorationLine: 'underline',
                    }}>
                    Đổi
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View
                style={{
                  backgroundColor: '#FFFBEB',
                  borderBottomWidth: 1,
                  borderBottomColor: '#FDE68A',
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  gap: 5,
                }}>
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '700',
                    color: '#92400E',
                  }}>
                  📩 Nhập Gmail để nhận thông báo ngay khi Tiệm trả lời (kể cả khi bạn thoát web):
                </Text>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}>
                  <TextInput
                    style={{
                      flex: 1,
                      minWidth: 0,
                      backgroundColor: '#FFFFFF',
                      borderWidth: 1,
                      borderColor: '#FCD34D',
                      borderRadius: 8,
                      paddingHorizontal: 9,
                      paddingVertical: 6,
                      fontSize: 16,
                      color: '#3B281E',
                      }}
                    placeholder="Nhập Gmail của bạn (VD: tenban@gmail.com)..."
                    placeholderTextColor="#A1887F"
                    value={guestEmailDraft}
                    onChangeText={setGuestEmailDraft}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    returnKeyType="done"
                    onSubmitEditing={handleSaveGuestEmail}
                  />
                  <TouchableOpacity
                    onPress={handleSaveGuestEmail}
                    activeOpacity={0.85}
                    style={{
                      backgroundColor: '#4A3427',
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 8,
                    }}>
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '800',
                        color: '#FFFDF9',
                      }}>
                      Lưu
                    </Text>
                  </TouchableOpacity>
                  </View>
                  {guestEmailError ? (
                  <Text
                    style={{
                      fontSize: 10.5,
                      fontWeight: '700',
                      color: '#DC2626',
                    }}>
                    ⚠️ {guestEmailError}
                  </Text>
                  ) : null}
                  </View>
            )
            ) : activeAdminConversation ? (
            <View
              style={{
                backgroundColor: activeAdminConversation.customerEmail
                  ? '#ECFDF5'
                  : '#FAF5EF',
                borderBottomWidth: 1,
                borderBottomColor: activeAdminConversation.customerEmail
                    ? '#A7F3D0'
                    : '#E8DACB',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}>
                <Text
                  style={{
                    flex: 1,
                    fontSize: 11,
                    fontWeight: '700',
                    color: activeAdminConversation.customerEmail
                      ? '#065F46'
                      : '#7A6555',
                  }}
                  numberOfLines={1}>
                  {activeAdminConversation.customerEmail
                    ? `📩 Gmail: ${activeAdminConversation.customerEmail}`
                    : `💬 Đang chat: ${activeAdminConversation.customerName}`}
                </Text>
                <TouchableOpacity
                  onPress={() =>
                    void deleteConversation(activeAdminConversation.conversationId)
                  }
                  activeOpacity={0.8}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: '#FEE2E2',
                    borderWidth: 1,
                    borderColor: '#FCA5A5',
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 999,
                  }}>
                  <Trash2 size={11} color="#B91C1C" />
                  <Text
                    style={{
                      fontSize: 10.5,
                      fontWeight: '800',
                      color: '#B91C1C',
                    }}>
                    Xoá hội thoại
                  </Text>
                </TouchableOpacity>
                </View>
                ) : null}

          {/* Admin Customer Switcher Bar (Fixed 42px height, never stretches) */}
          {isAdmin && conversations.length > 0 && (
            <View style={styles.adminTabsBar}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.adminTabsScroll}>
                {conversations.map((conv) => {
                  const isSelected =
                    conv.conversationId === activeAdminConversation?.conversationId;
                  return (
                    <View key={conv.conversationId} style={styles.adminTabWrap}>
                      <TouchableOpacity
                        style={[
                          styles.adminTabPill,
                          isSelected && styles.adminTabPillActive,
                        ]}
                        onPress={() => {
                          setActiveConversationId(conv.conversationId);
                          markConversationRead(conv.conversationId);
                        }}
                        activeOpacity={0.8}>
                        <Text
                          style={[
                            styles.adminTabText,
                            isSelected && styles.adminTabTextActive,
                          ]}
                          numberOfLines={1}>
                          {conv.customerName}
                        </Text>
                        {conv.unreadForAdmin > 0 && (
                          <View style={styles.adminTabBadge}>
                            <Text style={styles.adminTabBadgeText}>
                              {conv.unreadForAdmin}
                            </Text>
                          </View>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.adminTabDeleteBtn}
                        onPress={() => void deleteConversation(conv.conversationId)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Trash2 size={12} color="#B91C1C" />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Main Messages Area (flex: 1) */}
          <ScrollView
            ref={scrollRef}
            style={styles.messagesScroll}
            contentContainerStyle={styles.messagesContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled">
            {isAdmin && displayedMessages.length === 0 ? (
              <View style={styles.emptyStateBox}>
                <Text style={styles.emptyStateEmoji}>🧶</Text>
                <Text style={styles.emptyStateTitle}>Chưa có tin nhắn nào</Text>
                <Text style={styles.emptyStateSub}>
                  Khi khách hàng nhắn tin hoặc ping sản phẩm, cuộc trò chuyện sẽ hiện ngay tại đây theo thời gian thực.
                </Text>
              </View>
            ) : (
              displayedMessages.map((msg) => {
                const isMine = isAdmin
                  ? msg.senderRole === 'admin'
                  : msg.senderRole === 'customer';
                const productImg = resolveProductImage(msg.product);

                return (
                  <View
                    key={msg.id}
                    style={[
                      styles.messageRow,
                      isMine ? styles.messageRowMine : styles.messageRowOther,
                    ]}>
                    <View
                      style={[
                        styles.messageBubble,
                        isMine ? styles.messageBubbleMine : styles.messageBubbleOther,
                      ]}>
                      {!isMine && (
                        <Text style={styles.senderLabel}>
                          {msg.senderRole === 'admin'
                            ? '🧶 Tiệm Cuộn Len'
                            : msg.senderName}
                        </Text>
                      )}

                      {/* Pinged Product Card inside Bubble */}
                      {msg.product && (
                        <TouchableOpacity
                          style={[
                            styles.pingedCard,
                            isMine ? styles.pingedCardMine : styles.pingedCardOther,
                          ]}
                          onPress={() => handleNavigateToProduct(msg.product!.id)}
                          activeOpacity={0.85}>
                          <View style={styles.pingedThumbBox}>
                            {productImg ? (
                              <Image
                                source={
                                  typeof productImg === 'string'
                                    ? { uri: productImg }
                                    : (productImg as any)
                                }
                                style={styles.pingedThumb}
                                resizeMode="cover"
                              />
                            ) : (
                              <Text style={{ fontSize: 18 }}>
                                {getCategoryEmoji(msg.product.category as any)}
                              </Text>
                            )}
                          </View>
                          <View style={styles.pingedMeta}>
                            <Text
                              style={[
                                styles.pingedName,
                                isMine && styles.pingedNameMine,
                              ]}
                              numberOfLines={1}>
                              {msg.product.name}
                            </Text>
                            <Text
                              style={[
                                styles.pingedPrice,
                                isMine && styles.pingedPriceMine,
                              ]}>
                              {formatVND(msg.product.price)}
                            </Text>
                          </View>
                          <ExternalLink
                            size={13}
                            color={isMine ? '#FAF5EE' : '#5C4332'}
                          />
                        </TouchableOpacity>
                      )}

                      {/* Customer Feedback + Screenshot Proof Card inside Bubble */}
                      {msg.voucherProof && (
                        <View
                          style={{
                            backgroundColor: isMine
                              ? 'rgba(255,253,249,0.14)'
                              : '#FFFBEB',
                            borderWidth: 1,
                            borderColor: isMine
                              ? 'rgba(253,230,138,0.45)'
                              : '#FCD34D',
                            borderRadius: 11,
                            padding: 8,
                            marginBottom: 6,
                            gap: 6,
                          }}>
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '900',
                              color: isMine ? '#FDE68A' : '#92400E',
                            }}>
                            {msg.voucherProof.missionType === 'video_unbox_25k'
                              ? '🎬 MỤC 1: VIDEO/STORY KHUI HÀNG + LINK WEB → GÓI QUÀ 60K (-25K + 1 SP 35K)'
                              : '👍 MỤC 2: FOLLOW FANPAGE FB + SHARE BÀI CÔNG KHAI (-15.000₫)'}
                          </Text>

                          {msg.voucherProof.proofImage ? (
                            <TouchableOpacity
                              onPress={() =>
                                setZoomedProofUri(
                                  msg.voucherProof?.proofImage || null
                                )
                              }
                              activeOpacity={0.85}
                              style={{
                                width: '100%',
                                height: 150,
                                borderRadius: 9,
                                overflow: 'hidden',
                                backgroundColor: '#EFE6DA',
                              }}>
                              {Platform.OS === 'web' ? (
                                React.createElement('img', {
                                  src: msg.voucherProof.proofImage,
                                  alt: 'Ảnh minh chứng nhận Voucher',
                                  style: {
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'cover',
                                    display: 'block',
                                  },
                                })
                              ) : (
                                <Image
                                  source={{ uri: msg.voucherProof.proofImage }}
                                  style={{ width: '100%', height: '100%' }}
                                  resizeMode="cover"
                                />
                              )}
                            </TouchableOpacity>
                          ) : null}

                          {msg.voucherProof.postUrl ? (
                            <TouchableOpacity
                              onPress={() => {
                                const u = msg.voucherProof?.postUrl || '';
                                if (u.startsWith('http')) {
                                  Linking.openURL(u);
                                }
                              }}
                              activeOpacity={0.8}>
                              <Text
                                style={{
                                  fontSize: 11,
                                  fontWeight: '700',
                                  color: isMine ? '#BAE6FD' : '#0369A1',
                                  textDecorationLine: 'underline',
                                }}
                                numberOfLines={1}>
                                🔗 Link bài đăng: {msg.voucherProof.postUrl}
                              </Text>
                            </TouchableOpacity>
                          ) : null}

                          {isAdmin && (
                            <TouchableOpacity
                              onPress={() => void handleApproveAndIssueVoucher(msg)}
                              disabled={
                                issuingProofMsgId === msg.id ||
                                approvedProofKeys.has(msg.voucherProof.missionType)
                              }
                              activeOpacity={0.85}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                backgroundColor: approvedProofKeys.has(
                                  msg.voucherProof.missionType
                                )
                                  ? '#15803D'
                                  : '#9E3B46',
                                paddingVertical: 7,
                                paddingHorizontal: 10,
                                borderRadius: 8,
                              }}>
                              {issuingProofMsgId === msg.id ? (
                                <ActivityIndicator size="small" color="#FFFDF9" />
                              ) : (
                                <Gift size={13} color="#FFFDF9" />
                              )}
                              <Text
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: '900',
                                  color: '#FFFDF9',
                                }}>
                                {approvedProofKeys.has(msg.voucherProof.missionType)
                                  ? '✅ Đã cấp mã riêng cho khách này'
                                  : msg.voucherProof.missionType ===
                                      'video_unbox_25k'
                                    ? '🎟️ Duyệt & Cấp Gói Quà 60k (-25k + Chọn 1 SP 35k)'
                                    : '🎟️ Duyệt ảnh & Cấp mã riêng -15.000₫'}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}

                      {/* Issued Personal 1-to-1 Voucher Ticket inside Bubble */}
                      {msg.issuedVoucher && (
                        <View
                          style={{
                            backgroundColor: '#ECFDF5',
                            borderWidth: 1.5,
                            borderColor: '#6EE7B7',
                            borderRadius: 11,
                            padding: 9,
                            marginBottom: 6,
                            gap: 5,
                          }}>
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '900',
                              color: '#065F46',
                            }}>
                            {msg.issuedVoucher.missionType === 'video_unbox_25k'
                              ? `🎁 GÓI QUÀ 60K ĐỘC QUYỀN (-${formatVND(
                                  msg.issuedVoucher.discountAmount
                                )} + CHỌN 1 SP 35K 0₫)`
                              : `🎟️ VOUCHER ĐỘC QUYỀN 1 TÀI KHOẢN (-${formatVND(
                                  msg.issuedVoucher.discountAmount
                                )})`}
                          </Text>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              backgroundColor: '#FFFFFF',
                              borderWidth: 1,
                              borderColor: '#A7F3D0',
                              borderRadius: 8,
                              paddingHorizontal: 9,
                              paddingVertical: 6,
                            }}>
                            <Text
                              style={{
                                fontSize: 13,
                                fontWeight: '900',
                                color: '#047857',
                                letterSpacing: 0.5,
                              }}>
                              {msg.issuedVoucher.code}
                            </Text>
                            {!isAdmin && (
                              <TouchableOpacity
                                onPress={() =>
                                  void handleSaveIssuedVoucher(msg.issuedVoucher!)
                                }
                                activeOpacity={0.85}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 4,
                                  backgroundColor: '#047857',
                                  paddingHorizontal: 9,
                                  paddingVertical: 4,
                                  borderRadius: 6,
                                }}>
                                {copiedVoucherCode === msg.issuedVoucher.code ? (
                                  <Check size={12} color="#FFFFFF" />
                                ) : (
                                  <Copy size={12} color="#FFFFFF" />
                                )}
                                <Text
                                  style={{
                                    fontSize: 11,
                                    fontWeight: '800',
                                    color: '#FFFFFF',
                                  }}>
                                  {copiedVoucherCode === msg.issuedVoucher.code
                                    ? 'Đã lưu vào Ví!'
                                    : 'Lưu vào Ví'}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                          <Text
                            style={{
                              fontSize: 10,
                              fontWeight: '700',
                              color: '#065F46',
                            }}>
                            Áp dụng đơn mua lẻ từ{' '}
                            {formatVND(msg.issuedVoucher.minRetailSubtotal)} • Dùng
                            1 lần duy nhất • Tài khoản khác không dùng được
                          </Text>
                        </View>
                      )}

                      <Text
                        style={[
                          styles.messageText,
                          isMine ? styles.messageTextMine : styles.messageTextOther,
                        ]}>
                        {msg.text}
                      </Text>

                      <View style={styles.msgFooter}>
                        <Text
                          style={[
                            styles.msgTime,
                            isMine ? styles.msgTimeMine : styles.msgTimeOther,
                          ]}>
                          {formatTime(msg.createdAt)}
                        </Text>
                        {isMine && (
                          <CheckCheck size={12} color="rgba(250,245,238,0.75)" />
                        )}
                        {isAdmin && msg.id !== 'welcome_msg' && (
                          <TouchableOpacity
                            onPress={() => void deleteMessage(msg.id)}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            style={{ marginLeft: 4 }}>
                            <Trash2
                              size={11}
                              color={
                                isMine
                                  ? 'rgba(255,220,220,0.9)'
                                  : '#B91C1C'
                              }
                            />
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Collapsible Product Picker (Fixed height, never stretches) */}
          {showProductPicker && (
            <View style={styles.pickerDrawer}>
              <View style={styles.pickerSearchRow}>
                <View style={styles.pickerSearchBox}>
                  <Search size={13} color={COLORS.mediumText} />
                  <TextInput
                    style={styles.pickerSearchInput}
                    placeholder="Tìm sản phẩm để đính kèm..."
                    placeholderTextColor={COLORS.lightText}
                    value={pickerSearch}
                    onChangeText={setPickerSearch}
                  />
                </View>
                <TouchableOpacity
                  style={styles.pickerCloseBtn}
                  onPress={() => setShowProductPicker(false)}>
                  <X size={15} color="#3D2B1F" />
                </TouchableOpacity>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.pickerList}
                keyboardShouldPersistTaps="handled">
                {filteredPickerProducts.map((p) => {
                  const isSelected = pendingProduct?.id === p.id;
                  return (
                    <TouchableOpacity
                      key={p.id}
                      style={[
                        styles.pickerCard,
                        isSelected && styles.pickerCardSelected,
                      ]}
                      onPress={() => handleSelectProductToPing(p)}
                      activeOpacity={0.8}>
                      <View style={styles.pickerImgBox}>
                        {p.image ? (
                          <Image
                            source={
                              typeof p.image === 'string'
                                ? { uri: p.image }
                                : (p.image as any)
                            }
                            style={styles.pickerImg}
                            resizeMode="cover"
                          />
                        ) : (
                          <Text style={{ fontSize: 16 }}>
                            {getCategoryEmoji(p.category)}
                          </Text>
                        )}
                      </View>
                      <View style={styles.pickerCardInfo}>
                        <Text style={styles.pickerCardName} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text style={styles.pickerCardPrice}>
                          {formatVND(p.price)}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Attached Product Preview Bar (Fixed height) */}
          {pendingProduct && (
            <View style={styles.pendingBar}>
              <View style={styles.pendingThumbBox}>
                {pendingThumb ? (
                  <Image
                    source={
                      typeof pendingThumb === 'string'
                        ? { uri: pendingThumb }
                        : (pendingThumb as any)
                    }
                    style={styles.pendingThumb}
                    resizeMode="cover"
                  />
                ) : (
                  <Text style={{ fontSize: 15 }}>
                    {getCategoryEmoji(pendingProduct.category as any)}
                  </Text>
                )}
              </View>
              <View style={styles.pendingInfo}>
                <Text style={styles.pendingName} numberOfLines={1}>
                  📌 {pendingProduct.name}
                </Text>
                <Text style={styles.pendingPrice}>
                  {formatVND(pendingProduct.price)}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.pendingSendNowBtn}
                onPress={handleSend}
                activeOpacity={0.8}>
                <Text style={styles.pendingSendNowText}>Gửi SP</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.pendingClearBtn}
                onPress={() => setPendingProduct(null)}>
                <X size={14} color="#3D2B1F" />
              </TouchableOpacity>
            </View>
          )}

          {/* Compact Single-Line Quick Prompts (Fixed 36px wrapper so it NEVER expands) */}
          {showQuickChips && (
            <View style={styles.quickBarWrapper}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickBarContent}
                keyboardShouldPersistTaps="handled">
                {(isAdmin ? ADMIN_QUICK_REPLIES : CLIENT_QUICK_PROMPTS).map(
                  (prompt) => (
                    <TouchableOpacity
                      key={prompt}
                      style={styles.quickChip}
                      onPress={() => handleQuickPrompt(prompt)}
                      activeOpacity={0.75}>
                      <Text style={styles.quickChipText}>{prompt}</Text>
                    </TouchableOpacity>
                  )
                )}
              </ScrollView>
            </View>
          )}

          {/* Return to Checkout Bar when Customer is confirming Express Shipping Fee */}
          {!isAdmin && normalizedRoute === 'checkout' && (
            <TouchableOpacity
              style={styles.checkoutReturnBar}
              onPress={() => setIsOpen(false)}
              activeOpacity={0.85}>
              <Text style={styles.checkoutReturnText}>
                ← Quay lại trang Thanh toán để bấm Đồng ý giá Ship
              </Text>
            </TouchableOpacity>
          )}

          {/* Bottom Input Bar */}
          <View style={styles.inputBar}>
            <TouchableOpacity
              style={[
                styles.pingBtn,
                (showProductPicker || pendingProduct) && styles.pingBtnActive,
              ]}
              onPress={() => setShowProductPicker((v) => !v)}
              activeOpacity={0.8}>
              <Tag size={14} color="#3D2B1F" />
              <Text style={styles.pingBtnText}>+ SP</Text>
            </TouchableOpacity>

            <TextInput
              style={styles.textInput}
              placeholder={
                isAdmin ? 'Trả lời khách hàng...' : 'Nhắn tin cho tiệm...'
              }
              placeholderTextColor={COLORS.lightText}
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={handleSend}
              returnKeyType="send"
            />

            <TouchableOpacity
              style={[
                styles.sendBtn,
                !inputText.trim() && !pendingProduct && styles.sendBtnDisabled,
              ]}
              onPress={handleSend}
              disabled={!inputText.trim() && !pendingProduct}
              activeOpacity={0.8}>
              <Send size={15} color="#FAF5EE" />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      ) : (
        /* Floating Launcher Button when closed */
        <TouchableOpacity
          style={[styles.launcherBtn, isMobile && styles.launcherBtnMobile]}
          onPress={() => setIsOpen(true)}
          activeOpacity={0.85}>
          <View style={styles.launcherIconWrap}>
            <MessageCircle
              size={20}
              color="#FAF5EE"
              fill="rgba(250,245,238,0.18)"
            />
            {unreadCount > 0 && (
              <View style={styles.launcherBadge}>
                <Text style={styles.launcherBadgeText}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </Text>
              </View>
            )}
          </View>

          {!isMobile && (
            <View style={styles.launcherTextWrap}>
              <Text style={styles.launcherTitle}>
                {isAdmin ? 'Hộp thư khách' : 'Chat với Tiệm'}
              </Text>
              <Text style={styles.launcherSub}>
                {isAdmin
                  ? unreadCount > 0
                    ? `${unreadCount} tin nhắn mới`
                    : `${conversations.length} cuộc trò chuyện`
                  : 'Hỏi mẫu & đặt hàng'}
              </Text>
            </View>
          )}
          </TouchableOpacity>
          )}

          {/* Fullscreen Zoom Modal when clicking a Proof Screenshot */}
          {zoomedProofUri && (
          <TouchableOpacity
          activeOpacity={1}
          onPress={() => setZoomedProofUri(null)}
          style={{
            position: Platform.OS === 'web' ? ('fixed' as any) : 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.84)',
            zIndex: 9999,
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
          }}>
          {Platform.OS === 'web' ? (
            React.createElement('img', {
              src: zoomedProofUri,
              alt: 'Ảnh minh chứng phóng to',
              style: {
                maxWidth: '92vw',
                maxHeight: '85vh',
                objectFit: 'contain',
                borderRadius: 14,
              },
            })
          ) : (
            <Image
              source={{ uri: zoomedProofUri }}
              style={{ width: '100%', height: '80%' }}
              resizeMode="contain"
            />
          )}
          <Text
            style={{
              marginTop: 10,
              color: '#FFFDF9',
              fontSize: 13,
              fontWeight: '700',
            }}>
            Chạm bất kỳ đâu để đóng ảnh
          </Text>
          </TouchableOpacity>
          )}
          </View>
          );
          }

const styles = StyleSheet.create({
  rootOverlay: {
    position: 'absolute',
    zIndex: 250,
    alignItems: 'flex-end',
  },
  rootOverlayDesktop: {
    right: 20,
    bottom: 20,
  },
  rootOverlayMobileClosed: {
    right: 14,
    bottom: 84,
  },
  rootOverlayMobileOpen: {
    right: 10,
    left: 10,
    bottom: 14,
    zIndex: 999,
  },

  /* Launcher Button */
  launcherBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#3D2B1F',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: '#D8C3AD',
    ...SHADOWS.large,
  },
  launcherBtnMobile: {
    width: 46,
    height: 46,
    borderRadius: 23,
    paddingHorizontal: 0,
    paddingVertical: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  launcherIconWrap: {
    position: 'relative',
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  launcherBadge: {
    position: 'absolute',
    top: -6,
    right: -8,
    backgroundColor: COLORS.error,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FAF5EE',
  },
  launcherBadgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: '900',
  },
  launcherTextWrap: {
    paddingRight: 2,
  },
  launcherTitle: {
    color: '#FAF5EE',
    fontSize: 13,
    fontWeight: '800',
  },
  launcherSub: {
    color: '#D8C3AD',
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 1,
  },

  /* Chat Window */
  chatWindow: {
    backgroundColor: '#FAF5EE',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#D8C3AD',
    overflow: 'hidden',
    flexDirection: 'column',
    ...SHADOWS.large,
  },
  chatWindowDesktop: {
    width: 375,
    height: 500,
  },
  chatWindowMobile: {
    width: '100%',
    height: 450,
  },

  /* Header */
  header: {
    height: 58,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#D8C3AD',
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#C9B29B',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  avatarCircle: {
    position: 'relative',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FAF5EE',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#C4AA90',
  },
  avatarEmoji: {
    fontSize: 17,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#2E7D32',
    borderWidth: 1.5,
    borderColor: '#FAF5EE',
  },
  headerTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#2C1E14',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#5C4332',
    marginTop: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(250,245,238,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Admin Customer Switcher Bar */
  adminTabsBar: {
    height: 42,
    flexShrink: 0,
    flexGrow: 0,
    backgroundColor: '#F2E8DC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2D2C0',
    justifyContent: 'center',
  },
  adminTabsScroll: {
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 6,
  },
  adminTabWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  adminTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 28,
    paddingHorizontal: 11,
    borderRadius: 14,
    backgroundColor: '#FAF5EE',
    borderWidth: 1,
    borderColor: '#D8C3AD',
  },
  adminTabPillActive: {
    backgroundColor: '#3D2B1F',
    borderColor: '#3D2B1F',
  },
  adminTabText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#3D2B1F',
    maxWidth: 110,
  },
  adminTabTextActive: {
    color: '#FAF5EE',
  },
  adminTabBadge: {
    backgroundColor: COLORS.error,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminTabBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: COLORS.white,
  },
  adminTabDeleteBtn: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FDF0ED',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F5C9C0',
    marginLeft: -2,
  },

  /* Messages Stream */
  messagesScroll: {
    flex: 1,
    backgroundColor: '#FAF5EE',
  },
  messagesContent: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 8,
  },
  emptyStateBox: {
    paddingVertical: 48,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateEmoji: {
    fontSize: 28,
    marginBottom: 8,
  },
  emptyStateTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#3D2B1F',
    marginBottom: 4,
  },
  emptyStateSub: {
    fontSize: 12,
    color: '#7A6252',
    textAlign: 'center',
    lineHeight: 17,
  },
  messageRow: {
    flexDirection: 'row',
    width: '100%',
  },
  messageRowMine: {
    justifyContent: 'flex-end',
  },
  messageRowOther: {
    justifyContent: 'flex-start',
  },
  messageBubble: {
    maxWidth: '82%',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 16,
  },
  messageBubbleMine: {
    backgroundColor: '#3D2B1F',
    borderBottomRightRadius: 4,
  },
  messageBubbleOther: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#E5D5C3',
  },
  senderLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#7A5C44',
    marginBottom: 3,
  },
  messageText: {
    fontSize: 13,
    lineHeight: 18,
  },
  messageTextMine: {
    color: '#FAF5EE',
  },
  messageTextOther: {
    color: '#2C1E14',
  },
  msgFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 3,
  },
  msgTime: {
    fontSize: 9.5,
  },
  msgTimeMine: {
    color: 'rgba(250,245,238,0.68)',
  },
  msgTimeOther: {
    color: '#9A8270',
  },

  /* Pinged Product Card inside Bubble */
  pingedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 7,
    borderRadius: 11,
    marginBottom: 6,
    borderWidth: 1,
  },
  pingedCardMine: {
    backgroundColor: 'rgba(250,245,238,0.12)',
    borderColor: 'rgba(216,195,173,0.35)',
  },
  pingedCardOther: {
    backgroundColor: '#FAF5EE',
    borderColor: '#DFCBB5',
  },
  pingedThumbBox: {
    width: 38,
    height: 38,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#EFE6DA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pingedThumb: {
    width: '100%',
    height: '100%',
  },
  pingedMeta: {
    flex: 1,
    minWidth: 0,
  },
  pingedName: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2C1E14',
  },
  pingedNameMine: {
    color: '#FAF5EE',
  },
  pingedPrice: {
    fontSize: 11,
    fontWeight: '800',
    color: '#6D4C3D',
    marginTop: 1,
  },
  pingedPriceMine: {
    color: '#D8C3AD',
  },

  /* Product Picker Drawer */
  pickerDrawer: {
    height: 122,
    flexShrink: 0,
    flexGrow: 0,
    backgroundColor: '#F3ECE2',
    borderTopWidth: 1,
    borderTopColor: '#DFCBB5',
    paddingVertical: 7,
  },
  pickerSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    marginBottom: 6,
    gap: 6,
  },
  pickerSearchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 8,
    height: 34,
    gap: 5,
    borderWidth: 1,
    borderColor: '#DFCBB5',
  },
  pickerSearchInput: {
    flex: 1,
    fontSize: 16,
    color: '#2C1E14',
    paddingVertical: 0,
  },
  pickerCloseBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#E7D8C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerList: {
    paddingHorizontal: 10,
    gap: 7,
    alignItems: 'center',
  },
  pickerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 175,
    height: 64,
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    padding: 6,
    gap: 7,
    borderWidth: 1,
    borderColor: '#E2D2C0',
  },
  pickerCardSelected: {
    borderColor: '#3D2B1F',
    backgroundColor: '#FAF5EE',
  },
  pickerImgBox: {
    width: 48,
    height: 48,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#F3ECE2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerImg: {
    width: '100%',
    height: '100%',
  },
  pickerCardInfo: {
    flex: 1,
    minWidth: 0,
  },
  pickerCardName: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2C1E14',
  },
  pickerCardPrice: {
    fontSize: 11,
    fontWeight: '800',
    color: '#6D4C3D',
    marginTop: 2,
  },

  /* Pending Attached Product Bar */
  pendingBar: {
    height: 50,
    flexShrink: 0,
    flexGrow: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    backgroundColor: '#EFE5D8',
    borderTopWidth: 1,
    borderTopColor: '#D8C3AD',
  },
  pendingThumbBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#FAF5EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingThumb: {
    width: '100%',
    height: '100%',
  },
  pendingInfo: {
    flex: 1,
    minWidth: 0,
  },
  pendingName: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2C1E14',
  },
  pendingPrice: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#6D4C3D',
  },
  pendingSendNowBtn: {
    backgroundColor: '#3D2B1F',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  pendingSendNowText: {
    color: '#FAF5EE',
    fontSize: 11,
    fontWeight: '700',
  },
  pendingClearBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Compact Quick Prompts Wrapper (Fixed 36px height!) */
  quickBarWrapper: {
    height: 36,
    flexShrink: 0,
    flexGrow: 0,
    backgroundColor: '#FAF5EE',
    borderTopWidth: 1,
    borderTopColor: '#EFE5D8',
    justifyContent: 'center',
  },
  quickBarContent: {
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 6,
  },
  quickChip: {
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#F3ECE2',
    borderWidth: 1,
    borderColor: '#DFCBB5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4A3525',
  },

  /* Bottom Input Bar */
  inputBar: {
    height: 58,
    flexShrink: 0,
    flexGrow: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5D5C3',
  },
  pingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: '#F3ECE2',
    borderWidth: 1,
    borderColor: '#D8C3AD',
  },
  pingBtnActive: {
    backgroundColor: '#D8C3AD',
    borderColor: '#B59A7E',
  },
  pingBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#3D2B1F',
  },
  textInput: {
    flex: 1,
    height: 40,
    backgroundColor: '#FAF5EE',
    borderRadius: 20,
    paddingHorizontal: 13,
    fontSize: 16,
    color: '#2C1E14',
    borderWidth: 1,
    borderColor: '#E2D2C0',
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#3D2B1F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
  checkoutReturnBar: {
    backgroundColor: '#059669',
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkoutReturnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
});
