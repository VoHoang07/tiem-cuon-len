import { COLORS, SHADOWS, SPACING } from '@/constants/theme';
import { useAuth } from '@/store/AuthContext';
import { useChat } from '@/store/ChatContext';
import { useOrders } from '@/store/OrderContext';
import { formatVND } from '@/utils/formatCurrency';
import {
    blockIpAddress,
    buildVisitorProfilesFromLogs,
    classifyAuditEntryTrafficSource,
    clearSecurityAuditLogs,
    fetchSecurityDashboardData,
    formatFriendlyDuration,
    isAuditEntryBot,
    parseFriendlyDeviceLabel,
    unblockIpAddress,
    type BlockedIpEntry,
    type SecurityAuditEntry,
    type VisitorProfileSummary,
} from '@/utils/securityGuard';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import {
    Activity,
    Ban,
    Bot,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronUp,
    Clock,
    Copy,
    Eye,
    Globe,
    Home,
    Lock,
    Mail,
    Phone,
    RefreshCw,
    Search,
    Shield,
    ShieldAlert,
    ShieldCheck,
    ShoppingBag,
    Smartphone,
    Trash2,
    UserCheck,
    Users,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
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

type DashboardTab = 'visitors' | 'raw_logs';
type VisitorFilter =
  | 'all'
  | 'online'
  | 'hot_leads'
  | 'ordered'
  | 'viewed_product'
  | 'identified'
  | 'bots';
type LogFilter = 'all' | 'alerts' | 'auth' | 'orders' | 'shopping' | 'visits';

const WEB_OVERFLOW_X_HIDDEN =
  Platform.OS === 'web' ? ({ overflowX: 'hidden' } as any) : undefined;
const WEB_WRAP_TEXT =
  Platform.OS === 'web'
    ? ({
        whiteSpace: 'normal',
        overflowWrap: 'break-word',
        wordBreak: 'break-word',
      } as any)
    : undefined;
const WEB_BREAK_ALL =
  Platform.OS === 'web'
    ? ({
        whiteSpace: 'normal',
        overflowWrap: 'anywhere',
        wordBreak: 'break-all',
      } as any)
    : undefined;

function formatAuditTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function formatShortTimeOnly(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const now = new Date();
    const isSameDay =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    if (isSameDay) {
      return d.toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    }
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatRelativeAgo(iso: string): string {
  try {
    const ms = Date.now() - new Date(iso).getTime();
    if (Number.isNaN(ms) || ms < 0) return 'Vừa xong';
    const sec = Math.floor(ms / 1000);
    if (sec < 45) return 'Vừa xong';
    const mins = Math.floor(sec / 60);
    if (mins < 60) return `${mins} phút trước`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} giờ trước`;
    const days = Math.floor(hours / 24);
    return `${days} ngày trước`;
  } catch {
    return '';
  }
}

function getEventLabel(eventType: SecurityAuditEntry['eventType']): {
  label: string;
  bg: string;
  color: string;
} {
  switch (eventType) {
    case 'BOT_TRAP_TRIGGERED':
      return { label: '🤖 Bẫy Bot (Hidden Field)', bg: '#FEE2E2', color: '#B91C1C' };
    case 'BLOCKED_IP_ATTEMPT':
      return { label: '⛔ IP bị chặn cố truy cập', bg: '#FEE2E2', color: '#991B1B' };
    case 'RATE_LIMIT_TRIGGERED':
      return {
        label: '⚡ Vượt giới hạn Request (Rate Limit)',
        bg: '#FEF3C7',
        color: '#B45309',
      };
    case 'AUTH_LOGIN_FAILED':
      return { label: '⚠️ Đăng nhập thất bại', bg: '#FFEDD5', color: '#C2410C' };
    case 'AUTH_LOGIN_SUCCESS':
      return { label: '✅ Đăng nhập thành công', bg: '#DCFCE7', color: '#15803D' };
    case 'AUTH_REGISTER_SUCCESS':
      return { label: '✨ Đăng ký tài khoản mới', bg: '#DCFCE7', color: '#15803D' };
    case 'AUTH_REGISTER_FAILED':
      return { label: '⚠️ Đăng ký thất bại', bg: '#FFEDD5', color: '#C2410C' };
    case 'PRODUCT_VIEW':
      return { label: '🧶 Xem chi tiết sản phẩm', bg: '#FEF3C7', color: '#92400E' };
    case 'PRODUCT_ENGAGED':
      return { label: '⏱️ Đứng xem kỹ sản phẩm', bg: '#FDE68A', color: '#78350F' };
    case 'CART_ADD_ITEM':
      return { label: '🛒 Thêm vào giỏ hàng', bg: '#E0F2FE', color: '#0369A1' };
    case 'CART_REMOVE_ITEM':
      return { label: '🗑️ Xoá khỏi giỏ hàng', bg: '#F1F5F9', color: '#475569' };
    case 'CHECKOUT_STARTED':
      return { label: '💳 Mở trang Thanh toán', bg: '#FFEDD5', color: '#C2410C' };
    case 'CHECKOUT_ORDER_CREATED':
      return { label: '🎉 Đặt đơn hàng thành công', bg: '#DCFCE7', color: '#15803D' };
    case 'CHAT_OPENED':
      return { label: '💬 Mở khung Chat', bg: '#F3E8FF', color: '#6B21A8' };
    case 'CHAT_MESSAGE_SENT':
      return { label: '✉️ Khách nhắn tin Chat', bg: '#F3E8FF', color: '#6B21A8' };
    case 'ADMIN_SECURITY_ACTION':
      return { label: '🛡️ Thao tác Bảo mật Admin', bg: '#F3E8FF', color: '#6B21A8' };
    case 'SERVER_API_ERROR':
      return {
        label: '🚨 Lỗi API Hệ thống (Global Handler)',
        bg: '#FEE2E2',
        color: '#991B1B',
      };
    case 'PAGE_VISIT':
    default:
      return { label: '👣 Mở trang trên Web', bg: '#F3EFEA', color: '#5C4332' };
  }
}

export default function PrivacyScreen() {
  const router = useRouter();
  const { user, role } = useAuth();
  const { orders } = useOrders();
  const { conversations } = useChat();
  const { width: rawWidth } = useWindowDimensions();
  const windowWidth =
    rawWidth > 0
      ? rawWidth
      : typeof window !== 'undefined' && window.innerWidth > 0
        ? window.innerWidth
        : 1024;
  const isMobile = windowWidth < 640;
  const isAdmin = role === 'admin';

  const [loading, setLoading] = useState(false);
  const [currentIp, setCurrentIp] = useState('Đang kiểm tra...');
  const [currentLocation, setCurrentLocation] = useState('VN');
  const [currentAsn, setCurrentAsn] = useState('');
  const [logs, setLogs] = useState<SecurityAuditEntry[]>([]);
  const [blocklist, setBlocklist] = useState<BlockedIpEntry[]>([]);

  // View modes & filters
  const [activeTab, setActiveTab] = useState<DashboardTab>('visitors');
  const [hideAdminVisits, setHideAdminVisits] = useState(true);
  const [hideBotVisits, setHideBotVisits] = useState(true);
  const [visitorFilter, setVisitorFilter] = useState<VisitorFilter>('all');
  const [expandedProfiles, setExpandedProfiles] = useState<Record<string, boolean>>({});
  const [copiedIpKey, setCopiedIpKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<LogFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [manualIpInput, setManualIpInput] = useState('');
  const [manualReasonInput, setManualReasonInput] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const data = await fetchSecurityDashboardData();
      setCurrentIp(data.telemetry.ip);
      setCurrentLocation(data.telemetry.location);
      setCurrentAsn(data.telemetry.asn);
      setLogs(data.logs);
      setBlocklist(data.blocklist);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void loadDashboard();
    }
  }, [isAdmin, loadDashboard]);

  const blockedIpSet = useMemo(
    () => new Set(blocklist.map((b) => b.ip.trim())),
    [blocklist]
  );

  // Build stitched per-human Visitor Profiles (combining Logs + Orders + Live Chat)
  const allVisitorProfiles = useMemo(
    () =>
      buildVisitorProfilesFromLogs(logs, {
        orders,
        conversations,
      }),
    [logs, orders, conversations]
  );

  const nonAdminVisitorProfiles = useMemo(() => {
    if (!hideAdminVisits) return allVisitorProfiles;
    return allVisitorProfiles.filter(
      (p) => !p.isAdmin && p.ip !== currentIp
    );
  }, [allVisitorProfiles, hideAdminVisits, currentIp]);

  const hiddenAdminCount = Math.max(
    0,
    allVisitorProfiles.length - nonAdminVisitorProfiles.length
  );

  // Separate flagged Bots/Crawlers from real human customers
  const botVisitorProfiles = useMemo(
    () => nonAdminVisitorProfiles.filter((p) => p.isBot),
    [nonAdminVisitorProfiles]
  );

  // Always exclude Bots from "Khách truy cập thật" & "Nguồn Khách Vào Web"
  const realCustomerProfiles = useMemo(
    () => nonAdminVisitorProfiles.filter((p) => !p.isBot),
    [nonAdminVisitorProfiles]
  );

  const hiddenBotCount = botVisitorProfiles.length;

  const botVisitorKeySet = useMemo(
    () =>
      new Set(
        botVisitorProfiles.flatMap((p) => [p.visitorId, p.profileKey]).filter(Boolean)
      ),
    [botVisitorProfiles]
  );

  // High-signal Visitor Metrics (strictly real human visitors, never inflated by Bots)
  const visitorStats = useMemo(() => {
    let onlineNow = 0;
    let viewedProduct = 0;
    let hotLeads = 0; // Added to cart or started checkout or sent chat without ordering yet
    let ordered = 0;
    let identified = 0;

    for (const p of realCustomerProfiles) {
      if (p.isOnlineNow) onlineNow += 1;
      if (p.viewedProducts.length > 0) viewedProduct += 1;
      if (
        p.stage === 'checkout_abandoned' ||
        p.stage === 'cart_added' ||
        p.stage === 'chatting'
      ) {
        hotLeads += 1;
      }
      if (p.stage === 'ordered') ordered += 1;
      if (p.isIdentified) identified += 1;
    }

    return {
      totalVisitors: realCustomerProfiles.length,
      onlineNow,
      viewedProduct,
      hotLeads,
      ordered,
      identified,
    };
  }, [realCustomerProfiles]);

  // Traffic Source Breakdown counted per UNIQUE REAL VISITOR (excluding Bots & Admin)
  const trafficBreakdown = useMemo(() => {
    let typedMobile = 0;
    let typedDesktop = 0;
    let googleSearch = 0;
    let tiktokAppOrConfirmed = 0;
    let socialZaloFbIg = 0;

    for (const p of realCustomerProfiles) {
      const cat = p.trafficSource.category;
      if (cat === 'google_search') {
        googleSearch += 1;
      } else if (cat === 'tiktok') {
        tiktokAppOrConfirmed += 1;
      } else if (cat === 'social_zalo_fb_ig') {
        socialZaloFbIg += 1;
      } else {
        const isMobileUa = /iPhone|iPad|iPod|Android/i.test(p.userAgent || '');
        if (isMobileUa) typedMobile += 1;
        else typedDesktop += 1;
      }
    }

    return {
      typedMobile,
      typedDesktop,
      googleSearch,
      tiktokAppOrConfirmed,
      socialZaloFbIg,
    };
  }, [realCustomerProfiles]);

  // Top Viewed Products across real visitors (excluding Bots)
  const topViewedProducts = useMemo(() => {
    const map = new Map<
      string,
      { name: string; viewerCount: number; cartCount: number; maxDwellSec: number }
    >();
    for (const p of realCustomerProfiles) {
      for (const vp of p.viewedProducts) {
        const prev = map.get(vp.name) || {
          name: vp.name,
          viewerCount: 0,
          cartCount: 0,
          maxDwellSec: 0,
        };
        prev.viewerCount += 1;
        prev.maxDwellSec = Math.max(prev.maxDwellSec, vp.maxDurationSec);
        map.set(vp.name, prev);
      }
      for (const cp of p.cartProducts) {
        const prev = map.get(cp.name) || {
          name: cp.name,
          viewerCount: 0,
          cartCount: 0,
          maxDwellSec: 0,
        };
        prev.cartCount += cp.quantity;
        map.set(cp.name, prev);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.viewerCount - a.viewerCount || b.cartCount - a.cartCount)
      .slice(0, 6);
  }, [realCustomerProfiles]);

  const filteredVisitors = useMemo(() => {
    const basePool =
      visitorFilter === 'bots'
        ? botVisitorProfiles
        : hideBotVisits
          ? realCustomerProfiles
          : nonAdminVisitorProfiles;

    return basePool.filter((p) => {
      if (visitorFilter === 'online' && !p.isOnlineNow) return false;
      if (
        visitorFilter === 'hot_leads' &&
        p.stage !== 'checkout_abandoned' &&
        p.stage !== 'cart_added' &&
        p.stage !== 'chatting'
      ) {
        return false;
      }
      if (visitorFilter === 'ordered' && p.stage !== 'ordered') return false;
      if (
        visitorFilter === 'viewed_product' &&
        p.viewedProducts.length === 0
      ) {
        return false;
      }
      if (visitorFilter === 'identified' && !p.isIdentified) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const productNames = p.viewedProducts.map((v) => v.name).join(' ');
        const cartNames = p.cartProducts.map((c) => c.name).join(' ');
        const hay = `${p.displayName} ${p.shortCode} ${p.email || ''} ${
          p.phone || ''
        } ${p.ip} ${p.location} ${p.asn} ${p.deviceSummary} ${
          p.botReason || ''
        } ${p.trafficSource.badgeLabel} ${productNames} ${cartNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    botVisitorProfiles,
    realCustomerProfiles,
    nonAdminVisitorProfiles,
    hideBotVisits,
    visitorFilter,
    searchQuery,
  ]);

  const filteredLogs = useMemo(() => {
    return logs.filter((item) => {
      if (hideAdminVisits && (item.isAdminActor || item.ip === currentIp)) {
        if (item.eventType !== 'ADMIN_SECURITY_ACTION') return false;
      }
      if (hideBotVisits && filter !== 'alerts') {
        const isSecurityAlertEvent =
          item.eventType === 'BOT_TRAP_TRIGGERED' ||
          item.eventType === 'BLOCKED_IP_ATTEMPT' ||
          item.eventType === 'RATE_LIMIT_TRIGGERED';
        if (
          !isSecurityAlertEvent &&
          (isAuditEntryBot(item) ||
            (item.visitorId && botVisitorKeySet.has(item.visitorId)))
        ) {
          return false;
        }
      }
      if (filter === 'alerts') {
        if (
          item.severity === 'INFO' &&
          item.eventType !== 'AUTH_LOGIN_FAILED' &&
          item.eventType !== 'RATE_LIMIT_TRIGGERED' &&
          item.eventType !== 'BOT_TRAP_TRIGGERED' &&
          item.eventType !== 'BLOCKED_IP_ATTEMPT' &&
          !isAuditEntryBot(item)
        ) {
          return false;
        }
      } else if (filter === 'auth') {
        if (!item.eventType.startsWith('AUTH_')) return false;
      } else if (filter === 'orders') {
        if (item.eventType !== 'CHECKOUT_ORDER_CREATED') return false;
      } else if (filter === 'shopping') {
        if (
          ![
            'PRODUCT_VIEW',
            'PRODUCT_ENGAGED',
            'CART_ADD_ITEM',
            'CART_REMOVE_ITEM',
            'CHECKOUT_STARTED',
            'CHAT_OPENED',
            'CHAT_MESSAGE_SENT',
          ].includes(item.eventType)
        ) {
          return false;
        }
      } else if (filter === 'visits') {
        if (item.eventType !== 'PAGE_VISIT') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const srcInfo = classifyAuditEntryTrafficSource(item);
        const hay = `${item.ip} ${item.location} ${item.userEmail} ${
          item.customerName || ''
        } ${item.customerPhone || ''} ${item.path} ${item.eventType} ${
          item.botReason || ''
        } ${item.userAgent} ${JSON.stringify(item.details || {})} ${
          srcInfo.badgeLabel
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    logs,
    filter,
    searchQuery,
    hideAdminVisits,
    hideBotVisits,
    botVisitorKeySet,
    currentIp,
  ]);

  const alertCount = useMemo(
    () =>
      logs.filter(
        (l) =>
          l.severity !== 'INFO' ||
          l.eventType === 'AUTH_LOGIN_FAILED' ||
          l.eventType === 'RATE_LIMIT_TRIGGERED' ||
          l.eventType === 'BOT_TRAP_TRIGGERED' ||
          l.eventType === 'BLOCKED_IP_ATTEMPT' ||
          isAuditEntryBot(l)
      ).length,
    [logs]
  );

  const toggleExpandProfile = (key: string) => {
    setExpandedProfiles((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopyIp = async (ip: string, key: string) => {
    const clean = String(ip || '').trim();
    if (!clean || clean === 'unknown') return;
    try {
      await Clipboard.setStringAsync(clean);
    } catch {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(clean);
        }
      } catch {
        // ignore
      }
    }
    setCopiedIpKey(key);
    setTimeout(() => {
      setCopiedIpKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const handleManualBlockIp = async () => {
    const clean = manualIpInput.trim();
    if (!clean) {
      Alert.alert('Thiếu IP', 'Vui lòng nhập địa chỉ IP cần chặn.');
      return;
    }
    if (clean === currentIp) {
      Alert.alert(
        'Cảnh báo',
        'Đây là địa chỉ IP hiện tại của bạn. Bạn không nên tự chặn IP quản trị của mình.'
      );
      return;
    }
    await blockIpAddress(
      clean,
      manualReasonInput.trim() || 'Chặn thủ công bởi Quản trị viên',
      user?.email
    );
    setManualIpInput('');
    setManualReasonInput('');
    await loadDashboard();
  };

  const handleToggleBlockIp = async (ip: string) => {
    const clean = ip.trim();
    if (!clean || clean === 'unknown') return;
    if (blockedIpSet.has(clean)) {
      await unblockIpAddress(clean, user?.email);
      await loadDashboard();
      return;
    }
    if (clean === currentIp) {
      Alert.alert(
        'IP Quản trị viên',
        'Đây là IP thiết bị hiện tại của bạn, không thể tự khóa.'
      );
      return;
    }
    await blockIpAddress(
      clean,
      'Phát hiện bất thường trong Nhật ký truy cập',
      user?.email
    );
    await loadDashboard();
  };

  const handleClearLogs = async () => {
    await clearSecurityAuditLogs();
    await loadDashboard();
  };

  const renderVisitorCard = (profile: VisitorProfileSummary, index: number) => {
    const isBlocked = blockedIpSet.has(profile.ip);
    const isExpanded =
      expandedProfiles[profile.profileKey] !== undefined
        ? expandedProfiles[profile.profileKey]
        : index < 3; // Auto-open the 3 most recent visitors so Admin sees full details immediately!

    return (
      <View
        key={profile.profileKey}
        style={[
          styles.visitorCard,
          profile.isBot && styles.visitorCardBot,
          profile.stage === 'ordered' && styles.visitorCardOrdered,
          profile.stage === 'checkout_abandoned' && styles.visitorCardHotLead,
          isBlocked && styles.logCardCritical,
        ]}>
        {/* Top Row: Avatar/Badge + Identity + Last Seen */}
        <View style={styles.visitorHeaderRow}>
          <View style={styles.visitorIdentityLeft}>
            <View
              style={[
                styles.visitorAvatar,
                profile.isBot
                  ? { backgroundColor: '#EEF2FF', borderColor: '#C7D2FE' }
                  : profile.isIdentified
                    ? { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }
                    : { backgroundColor: '#F5EFE6', borderColor: '#E2D6C5' },
              ]}>
              {profile.isBot ? (
                <Bot size={19} color="#4338CA" />
              ) : (
                <Text style={styles.visitorAvatarEmoji}>
                  {profile.isAdmin
                    ? '👑'
                    : profile.stage === 'ordered'
                      ? '🛍️'
                      : profile.isIdentified
                        ? '👤'
                        : '🕵️'}
                </Text>
              )}
              {profile.isOnlineNow && !profile.isBot && (
                <View style={styles.visitorOnlineDot} />
              )}
            </View>

            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.visitorNameLine}>
                <Text style={styles.visitorNameText} numberOfLines={2}>
                  {profile.displayName}
                </Text>
                {profile.isOnlineNow && !profile.isBot && (
                  <View style={styles.onlinePill}>
                    <Text style={styles.onlinePillText}>● Đang xem web</Text>
                  </View>
                )}
                {profile.visitCount > 1 && (
                  <View style={styles.returningPill}>
                    <Text style={styles.returningPillText}>
                      Quay lại lần {profile.visitCount}
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.visitorSubMeta}>
                {profile.deviceSummary}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.visitorRightTimeBox,
              isMobile && styles.visitorRightTimeBoxMobile,
            ]}>
            <Text style={styles.visitorRelativeTime}>
              {formatRelativeAgo(profile.lastSeenAt)}
            </Text>
            <Text style={styles.visitorExactTime}>
              {formatAuditTime(profile.lastSeenAt)}
            </Text>
          </View>
        </View>

        {/* Contact Info Box if Identified (Logged in / Chatted / Ordered) */}
        {(profile.email || profile.phone) && (
          <View style={styles.contactBanner}>
            <UserCheck size={14} color="#047857" />
            <View style={styles.contactItemsWrap}>
              {profile.phone && (
                <View style={styles.contactInlineItem}>
                  <Phone size={12} color="#065F46" />
                  <Text style={styles.contactValueBold}>{profile.phone}</Text>
                </View>
              )}
              {profile.email && (
                <View style={styles.contactInlineItem}>
                  <Mail size={12} color="#065F46" />
                  <Text style={styles.contactValueText}>{profile.email}</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Stage + Traffic Source + Stay Duration Badges */}
        <View style={styles.badgesWrapRow}>
          {profile.isBot && (
            <View style={styles.botFlagPill}>
              <Bot size={12} color="#4338CA" style={{ marginTop: 1, flexShrink: 0 }} />
              <Text style={styles.botFlagPillText}>
                Bot/Crawler: {profile.botReason || 'Nhận diện tự động'}
              </Text>
            </View>
          )}

          <View
            style={[
              styles.stagePill,
              { backgroundColor: profile.stageBadge.bg },
            ]}>
            <Text
              style={[
                styles.stagePillText,
                { color: profile.stageBadge.color },
              ]}>
              {profile.stageBadge.label}
            </Text>
          </View>

          <View
            style={[
              styles.stagePill,
              { backgroundColor: profile.trafficSource.bg },
            ]}>
            <Text
              style={[
                styles.stagePillText,
                { color: profile.trafficSource.color },
              ]}>
              {profile.trafficSource.badgeLabel}
            </Text>
          </View>

          <View style={styles.durationPill}>
            <Clock size={11} color="#5C4332" style={{ flexShrink: 0 }} />
            <Text style={styles.durationPillText}>
              Ở lại: {formatFriendlyDuration(profile.estimatedDurationSec)}
            </Text>
          </View>

          <View style={styles.networkPill}>
            <Globe size={11} color="#5C4332" style={{ marginTop: 2, flexShrink: 0 }} />
            <Text style={styles.networkIpText}>
              {profile.location} • IP {profile.ip}
              {profile.asn ? ` (${profile.asn})` : ''}
            </Text>
            {profile.ip && profile.ip !== 'unknown' && (
              <TouchableOpacity
                style={styles.copyIpBtn}
                onPress={() => handleCopyIp(profile.ip, profile.profileKey)}
                activeOpacity={0.75}
                accessibilityLabel="Sao chép địa chỉ IP">
                {copiedIpKey === profile.profileKey ? (
                  <Check size={11} color="#15803D" />
                ) : (
                  <Copy size={11} color="#5C4332" />
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Quick Shopping Summary: Which exact products they viewed / added to cart / ordered */}
        {(profile.viewedProducts.length > 0 ||
          profile.cartProducts.length > 0 ||
          profile.ordersCreated.length > 0) && (
          <View style={styles.interestBox}>
            {profile.viewedProducts.length > 0 && (
              <View style={styles.interestGroup}>
                <Text style={styles.interestLabel}>
                  🧶 Sản phẩm đã bấm vào xem ({profile.viewedProducts.length}):
                </Text>
                <View style={styles.productChipsRow}>
                  {profile.viewedProducts.map((vp) => (
                    <TouchableOpacity
                      key={vp.id}
                      style={styles.viewedProdChip}
                      onPress={() => {
                        if (vp.id && !vp.id.startsWith('/')) {
                          router.push(`/product/${vp.id}` as any);
                        }
                      }}
                      activeOpacity={0.8}>
                      <Text style={styles.viewedProdName}>
                        {vp.name}
                        {vp.variant ? ` (${vp.variant})` : ''}
                        {vp.maxDurationSec >= 10 && (
                          <Text style={styles.viewedProdDwell}>
                            {' '}
                            • xem {formatFriendlyDuration(vp.maxDurationSec)}
                          </Text>
                        )}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {profile.cartProducts.length > 0 && (
              <View style={styles.interestGroup}>
                <Text style={[styles.interestLabel, { color: '#0369A1' }]}>
                  🛒 Đã thêm vào giỏ hàng:
                </Text>
                <View style={styles.productChipsRow}>
                  {profile.cartProducts.map((cp, idx) => (
                    <View key={`${cp.name}_${idx}`} style={styles.cartProdChip}>
                      <Text style={styles.cartProdText}>
                        {cp.name}
                        {cp.variant ? ` (${cp.variant})` : ''} ×{cp.quantity}
                        {cp.price ? ` • ${formatVND(cp.price)}` : ''}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {profile.ordersCreated.length > 0 && (
              <View style={styles.interestGroup}>
                <Text style={[styles.interestLabel, { color: '#15803D' }]}>
                  🎉 Đơn hàng đã chốt:
                </Text>
                <View style={styles.productChipsRow}>
                  {profile.ordersCreated.map((ord) => (
                    <TouchableOpacity
                      key={ord.orderId}
                      style={styles.orderProdChip}
                      onPress={() =>
                        router.push(`/orders/${ord.orderId}` as any)
                      }
                      activeOpacity={0.8}>
                      <Text style={styles.orderProdText}>
                        #{ord.orderId} — {formatVND(ord.total)}
                        {ord.paymentMethod ? ` (${ord.paymentMethod})` : ''} ›
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}
          </View>
        )}

        {/* Expandable Step-by-Step Journey Timeline */}
        <View style={styles.visitorFooterActions}>
          <TouchableOpacity
            style={styles.timelineToggleBtn}
            onPress={() => toggleExpandProfile(profile.profileKey)}
            activeOpacity={0.8}>
            {isExpanded ? (
              <ChevronUp size={15} color={COLORS.primary} />
            ) : (
              <ChevronDown size={15} color={COLORS.primary} />
            )}
            <Text style={styles.timelineToggleText}>
              {isExpanded
                ? `Thu gọn hành trình (${profile.timeline.length} bước)`
                : `Xem chi tiết từng bước khách bấm (${profile.timeline.length} bước)`}
            </Text>
          </TouchableOpacity>

          {profile.ip && profile.ip !== 'unknown' && !profile.isAdmin && (
            <TouchableOpacity
              style={[
                styles.ipActionBtn,
                isBlocked && styles.ipActionBtnUnblock,
              ]}
              onPress={() => handleToggleBlockIp(profile.ip)}
              activeOpacity={0.8}>
              <Ban size={12} color={isBlocked ? '#15803D' : '#B91C1C'} />
              <Text
                style={[
                  styles.ipActionBtnText,
                  isBlocked && { color: '#15803D' },
                ]}>
                {isBlocked ? 'Bỏ chặn IP' : 'Chặn IP này'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {isExpanded && (
          <View style={styles.timelineContainer}>
            <Text style={styles.timelineHeaderTitle}>
              📍 Hành trình từ lúc vào web đến lúc rời đi:
            </Text>
            {profile.timeline.map((step, sIdx) => {
              const isLast = sIdx === profile.timeline.length - 1;
              return (
                <View key={step.id} style={styles.timelineRow}>
                  <View style={styles.timelineLeftRail}>
                    <View
                      style={[
                        styles.timelineDot,
                        step.highlightBg
                          ? {
                              backgroundColor: step.highlightBg,
                              borderColor: step.highlightColor || '#D8C3AD',
                            }
                          : undefined,
                      ]}>
                      <Text style={{ fontSize: 11 }}>{step.icon}</Text>
                    </View>
                    {!isLast && <View style={styles.timelineVerticalLine} />}
                  </View>

                  <View style={styles.timelineContentBox}>
                    <View style={styles.timelineStepHeader}>
                      <Text
                        style={[
                          styles.timelineStepTitle,
                          step.highlightColor
                            ? { color: step.highlightColor }
                            : undefined,
                        ]}>
                        {step.title}
                      </Text>
                      <Text style={styles.timelineStepTime}>
                        {formatShortTimeOnly(step.timestamp)}
                      </Text>
                    </View>
                    {step.subtitle ? (
                      <Text style={styles.timelineStepSub}>{step.subtitle}</Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.container}>
          {/* Header */}
          <View style={[styles.header, isMobile && styles.headerMobile]}>
            <View style={styles.headerLeft}>
              <TouchableOpacity
                onPress={() => {
                  if (router.canGoBack()) router.back();
                  else router.replace('/');
                }}
                style={styles.backBtn}>
                <ChevronLeft size={24} color={COLORS.darkText} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.homeBtn}
                onPress={() => router.replace('/')}>
                <Home size={20} color={COLORS.darkText} />
              </TouchableOpacity>
            </View>
            <Text
              style={[styles.headerTitle, isMobile && styles.headerTitleMobile]}>
              {isAdmin
                ? 'Khách Truy Cập & Bảo Mật Hệ Thống'
                : 'Bảo Mật & Quyền Riêng Tư'}
            </Text>
            {isAdmin ? (
              <TouchableOpacity
                style={styles.refreshIconBtn}
                onPress={loadDashboard}
                activeOpacity={0.75}>
                {loading ? (
                  <ActivityIndicator size="small" color={COLORS.primary} />
                ) : (
                  <RefreshCw size={18} color={COLORS.primary} />
                )}
              </TouchableOpacity>
            ) : (
              <View style={{ width: 40 }} />
            )}
          </View>

          {isAdmin && (
            <>
              {/* Active Protection Banner + Admin & Bot Exclusion Toggles */}
              <View style={[styles.shieldBanner, isMobile && styles.cardInnerMobile]}>
                <View style={styles.shieldBannerTop}>
                  <View style={styles.shieldIconWrap}>
                    <ShieldCheck size={24} color="#15803D" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.shieldTitle}>
                      Theo dõi hành trình khách thật & Phòng thủ đa lớp
                    </Text>
                    <Text style={styles.shieldSub}>
                      IP thiết bị của bạn: {currentIp} ({currentLocation}
                      {currentAsn ? ` • ${currentAsn}` : ''}) — Tự động không ghi lượt lướt thử của Admin
                    </Text>
                  </View>
                </View>

                <View style={styles.adminFilterToggleRow}>
                  <TouchableOpacity
                    style={[
                      styles.adminExcludePill,
                      hideAdminVisits && styles.adminExcludePillActive,
                    ]}
                    onPress={() => setHideAdminVisits((v) => !v)}
                    activeOpacity={0.8}>
                    <CheckCircle2
                      size={14}
                      color={hideAdminVisits ? '#FFFFFF' : '#166534'}
                      style={{ marginTop: 2, flexShrink: 0 }}
                    />
                    <Text
                      style={[
                        styles.adminExcludeText,
                        hideAdminVisits && { color: '#FFFFFF' },
                      ]}>
                      {hideAdminVisits
                        ? `Đang lọc sạch lượt của Admin (${hiddenAdminCount} thiết bị Admin đã ẩn)`
                        : 'Đang hiện cả lượt truy cập của Admin'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.botExcludePill,
                      hideBotVisits && styles.botExcludePillActive,
                    ]}
                    onPress={() => {
                      if (hideBotVisits) {
                        setHideBotVisits(false);
                        setActiveTab('visitors');
                        setVisitorFilter('bots');
                      } else {
                        setHideBotVisits(true);
                        if (visitorFilter === 'bots') setVisitorFilter('all');
                      }
                    }}
                    activeOpacity={0.8}>
                    <Bot
                      size={14}
                      color={hideBotVisits ? '#FFFFFF' : '#3730A3'}
                      style={{ marginTop: 2, flexShrink: 0 }}
                    />
                    <Text
                      style={[
                        styles.botExcludeText,
                        hideBotVisits && { color: '#FFFFFF' },
                      ]}>
                      {hideBotVisits
                        ? `Đã ẩn ${hiddenBotCount} lượt Bot/Crawler`
                        : `Đang xem ${hiddenBotCount} lượt Bot/Crawler (Bấm để ẩn)`}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* High-Clarity Customer Funnel Metrics */}
              <View style={[styles.metricsGrid, isMobile && styles.cardMobile]}>
                <TouchableOpacity
                  style={[
                    styles.metricCard,
                    visitorFilter === 'all' && styles.metricCardSelected,
                  ]}
                  onPress={() => {
                    setActiveTab('visitors');
                    setVisitorFilter('all');
                  }}
                  activeOpacity={0.8}>
                  <Users size={18} color={COLORS.primary} />
                  <Text style={styles.metricValue}>
                    {visitorStats.totalVisitors}
                  </Text>
                  <Text style={styles.metricLabel}>Khách truy cập thật</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.metricCard,
                    visitorFilter === 'online' && styles.metricCardSelected,
                  ]}
                  onPress={() => {
                    setActiveTab('visitors');
                    setVisitorFilter('online');
                  }}
                  activeOpacity={0.8}>
                  <Activity size={18} color="#15803D" />
                  <Text style={[styles.metricValue, { color: '#15803D' }]}>
                    {visitorStats.onlineNow}
                  </Text>
                  <Text style={styles.metricLabel}>Đang xem (5 phút qua)</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.metricCard,
                    visitorFilter === 'viewed_product' &&
                      styles.metricCardSelected,
                  ]}
                  onPress={() => {
                    setActiveTab('visitors');
                    setVisitorFilter('viewed_product');
                  }}
                  activeOpacity={0.8}>
                  <Eye size={18} color="#B45309" />
                  <Text style={[styles.metricValue, { color: '#B45309' }]}>
                    {visitorStats.viewedProduct}
                  </Text>
                  <Text style={styles.metricLabel}>Có bấm xem SP</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.metricCard,
                    visitorFilter === 'hot_leads' && styles.metricCardSelected,
                  ]}
                  onPress={() => {
                    setActiveTab('visitors');
                    setVisitorFilter('hot_leads');
                  }}
                  activeOpacity={0.8}>
                  <ShoppingBag size={18} color="#C2410C" />
                  <Text style={[styles.metricValue, { color: '#C2410C' }]}>
                    {visitorStats.hotLeads}
                  </Text>
                  <Text style={styles.metricLabel}>Bỏ giỏ / Sắp mua</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.metricCard,
                    visitorFilter === 'ordered' && styles.metricCardSelected,
                  ]}
                  onPress={() => {
                    setActiveTab('visitors');
                    setVisitorFilter('ordered');
                  }}
                  activeOpacity={0.8}>
                  <UserCheck size={18} color="#0369A1" />
                  <Text style={[styles.metricValue, { color: '#0369A1' }]}>
                    {visitorStats.ordered}
                  </Text>
                  <Text style={styles.metricLabel}>Đã đặt đơn</Text>
                </TouchableOpacity>
              </View>

              {/* Top Products Customers Actually Looked At */}
              {topViewedProducts.length > 0 && (
                <View style={[styles.adminCard, isMobile && styles.cardInnerMobile]}>
                  <View style={styles.sectionHeaderRow}>
                    <View style={styles.sectionTitleWrap}>
                      <ShoppingBag size={18} color="#B45309" style={{ flexShrink: 0 }} />
                      <Text style={styles.sectionTitle}>
                        Sản Phẩm Được Khách Bấm Xem Nhiều Nhất
                      </Text>
                    </View>
                  </View>

                  <View style={styles.topProductsWrap}>
                    {topViewedProducts.map((tp, idx) => (
                      <View
                        key={tp.name}
                        style={[
                          styles.topProductPill,
                          isMobile && styles.topProductPillMobile,
                        ]}>
                        <Text style={styles.topProductRank}>#{idx + 1}</Text>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.topProductName} numberOfLines={2}>
                            {tp.name}
                          </Text>
                          <Text style={styles.topProductMeta}>
                            {tp.viewerCount} khách xem
                            {tp.cartCount > 0
                              ? ` • ${tp.cartCount} lần thêm giỏ`
                              : ''}
                            {tp.maxDwellSec >= 10
                              ? ` • xem lâu nhất ${formatFriendlyDuration(
                                  tp.maxDwellSec
                                )}`
                              : ''}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* Traffic Source Attribution Card (Counted by Unique Real People, Excluding Bots) */}
              <View style={[styles.adminCard, isMobile && styles.cardInnerMobile]}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.sectionTitleWrap}>
                    <Globe size={18} color="#047857" style={{ flexShrink: 0 }} />
                    <Text style={styles.sectionTitle}>
                      Nguồn Khách Vào Web (Tính Theo Số Người Thật)
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.trafficCardsRow,
                    Platform.OS === 'web'
                      ? ({
                          display: 'grid',
                          gridTemplateColumns: isMobile
                            ? 'repeat(2, minmax(0, 1fr))'
                            : 'repeat(4, minmax(0, 1fr))',
                          gap: 10,
                        } as any)
                      : undefined,
                  ]}>
                  <View
                    style={[
                      styles.trafficSourceBox,
                      isMobile && styles.trafficSourceBoxMobile,
                      { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
                    ]}>
                    <Text
                      style={[
                        styles.trafficCountText,
                        isMobile && styles.trafficCountTextMobile,
                        { color: '#92400E' },
                      ]}>
                      {trafficBreakdown.typedMobile} người
                    </Text>
                    <Text
                      style={[
                        styles.trafficTitleText,
                        isMobile && styles.trafficTitleTextMobile,
                        { color: '#78350F' },
                      ]}>
                      Gõ / Dán web trên ĐT
                    </Text>
                    <Text
                      style={[
                        styles.trafficDescText,
                        isMobile && styles.trafficDescTextMobile,
                        { color: '#92400E' },
                      ]}>
                      Xem tên tiemcuonlen.shop từ video/bình luận rồi gõ Safari/Chrome
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.trafficSourceBox,
                      isMobile && styles.trafficSourceBoxMobile,
                      { backgroundColor: '#FDF2F8', borderColor: '#FBCFE8' },
                    ]}>
                    <Text
                      style={[
                        styles.trafficCountText,
                        isMobile && styles.trafficCountTextMobile,
                        { color: '#9D174D' },
                      ]}>
                      {trafficBreakdown.tiktokAppOrConfirmed} người
                    </Text>
                    <Text
                      style={[
                        styles.trafficTitleText,
                        isMobile && styles.trafficTitleTextMobile,
                        { color: '#831843' },
                      ]}>
                      Từ kênh TikTok
                    </Text>
                    <Text
                      style={[
                        styles.trafficDescText,
                        isMobile && styles.trafficDescTextMobile,
                        { color: '#9D174D' },
                      ]}>
                      Mở trong App TikTok hoặc chọn nguồn TikTok khi đặt hàng
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.trafficSourceBox,
                      isMobile && styles.trafficSourceBoxMobile,
                      { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
                    ]}>
                    <Text
                      style={[
                        styles.trafficCountText,
                        isMobile && styles.trafficCountTextMobile,
                        { color: '#065F46' },
                      ]}>
                      {trafficBreakdown.googleSearch} người
                    </Text>
                    <Text
                      style={[
                        styles.trafficTitleText,
                        isMobile && styles.trafficTitleTextMobile,
                        { color: '#064E3B' },
                      ]}>
                      Tìm Google / Cốc Cốc
                    </Text>
                    <Text
                      style={[
                        styles.trafficDescText,
                        isMobile && styles.trafficDescTextMobile,
                        { color: '#047857' },
                      ]}>
                      Khách tự tìm từ khóa đồ len handmade rồi bấm vào tiệm
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.trafficSourceBox,
                      isMobile && styles.trafficSourceBoxMobile,
                      { backgroundColor: '#F0F9FF', borderColor: '#BAE6FD' },
                    ]}>
                    <Text
                      style={[
                        styles.trafficCountText,
                        isMobile && styles.trafficCountTextMobile,
                        { color: '#075985' },
                      ]}>
                      {trafficBreakdown.socialZaloFbIg +
                        trafficBreakdown.typedDesktop}{' '}
                      người
                    </Text>
                    <Text
                      style={[
                        styles.trafficTitleText,
                        isMobile && styles.trafficTitleTextMobile,
                        { color: '#0C4A6E' },
                      ]}>
                      Máy tính & Zalo/FB/IG
                    </Text>
                    <Text
                      style={[
                        styles.trafficDescText,
                        isMobile && styles.trafficDescTextMobile,
                        { color: '#0369A1' },
                      ]}>
                      {trafficBreakdown.typedDesktop} Máy tính •{' '}
                      {trafficBreakdown.socialZaloFbIg} từ Zalo/FB/IG
                    </Text>
                  </View>
                </View>
              </View>

              {/* Main Switcher: Visitor Profiles vs Raw Security Logs + IP Blocklist */}
              <View style={[styles.adminCard, isMobile && styles.cardInnerMobile]}>
                <View style={styles.modeSwitchBar}>
                  <TouchableOpacity
                    style={[
                      styles.modeSwitchBtn,
                      isMobile && styles.modeSwitchBtnMobile,
                      activeTab === 'visitors' && styles.modeSwitchBtnActive,
                    ]}
                    onPress={() => setActiveTab('visitors')}
                    activeOpacity={0.85}>
                    <Users
                      size={15}
                      color={
                        activeTab === 'visitors' ? COLORS.white : COLORS.darkText
                      }
                      style={{ flexShrink: 0 }}
                    />
                    <Text
                      style={[
                        styles.modeSwitchText,
                        isMobile && styles.modeSwitchTextMobile,
                        activeTab === 'visitors' && styles.modeSwitchTextActive,
                      ]}
                      numberOfLines={1}>
                      Hồ Sơ Từng Khách ({realCustomerProfiles.length})
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.modeSwitchBtn,
                      isMobile && styles.modeSwitchBtnMobile,
                      activeTab === 'raw_logs' && styles.modeSwitchBtnActive,
                    ]}
                    onPress={() => setActiveTab('raw_logs')}
                    activeOpacity={0.85}>
                    <ShieldAlert
                      size={15}
                      color={
                        activeTab === 'raw_logs' ? COLORS.white : COLORS.darkText
                      }
                      style={{ flexShrink: 0 }}
                    />
                    <Text
                      style={[
                        styles.modeSwitchText,
                        isMobile && styles.modeSwitchTextMobile,
                        activeTab === 'raw_logs' && styles.modeSwitchTextActive,
                      ]}
                      numberOfLines={1}>
                      {isMobile
                        ? `Nhật Ký Kỹ Thuật (${filteredLogs.length})`
                        : `Nhật Ký Kỹ Thuật & Chặn IP (${filteredLogs.length})`}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Shared Search Bar + Refresh / Clear Buttons */}
                <View style={styles.toolbarRow}>
                  <View
                    style={[
                      styles.searchBar,
                      isMobile
                        ? { width: '100%', marginBottom: 0 }
                        : { flex: 1, marginBottom: 0 },
                    ]}>
                    <Search size={16} color={COLORS.mediumText} style={{ flexShrink: 0 }} />
                    <TextInput
                      style={styles.searchInput}
                      placeholder={
                        activeTab === 'visitors'
                          ? 'Tìm tên khách, SĐT, email, SP đã xem, IP...'
                          : 'Tìm theo IP, email, đường dẫn, thiết bị...'
                      }
                      placeholderTextColor={COLORS.lightText}
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      autoCapitalize="none"
                    />
                  </View>

                  <View style={styles.headerActionBtns}>
                    <TouchableOpacity
                      style={styles.smallActionBtn}
                      onPress={loadDashboard}
                      activeOpacity={0.8}>
                      <RefreshCw size={13} color={COLORS.primary} />
                      <Text style={styles.smallActionBtnText}>Làm mới</Text>
                    </TouchableOpacity>
                    {logs.length > 0 && (
                      <TouchableOpacity
                        style={[styles.smallActionBtn, styles.clearLogsBtn]}
                        onPress={handleClearLogs}
                        activeOpacity={0.8}>
                        <Trash2 size={13} color="#B91C1C" />
                        <Text
                          style={[
                            styles.smallActionBtnText,
                            { color: '#B91C1C' },
                          ]}>
                          Xóa log
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {activeTab === 'visitors' ? (
                  <>
                    {/* Visitor Funnel Filter Chips */}
                    <View style={styles.filterTabsRow}>
                      {(
                        [
                          {
                            id: 'all',
                            label: `Tất cả khách (${visitorStats.totalVisitors})`,
                          },
                          {
                            id: 'online',
                            label: `🟢 Đang online (${visitorStats.onlineNow})`,
                          },
                          {
                            id: 'hot_leads',
                            label: `🔥 Bỏ giỏ / Sắp mua (${visitorStats.hotLeads})`,
                          },
                          {
                            id: 'viewed_product',
                            label: `🧶 Đã xem SP (${visitorStats.viewedProduct})`,
                          },
                          {
                            id: 'ordered',
                            label: `🎉 Đã đặt đơn (${visitorStats.ordered})`,
                          },
                          {
                            id: 'identified',
                            label: `Đã rõ Tên/SĐT/Email (${visitorStats.identified})`,
                          },
                          ...(hiddenBotCount > 0
                            ? [
                                {
                                  id: 'bots' as VisitorFilter,
                                  label: `Bot / Crawler (${hiddenBotCount})`,
                                },
                              ]
                            : []),
                        ] as { id: VisitorFilter; label: string }[]
                      ).map((tab) => {
                        const active = visitorFilter === tab.id;
                        const isBotChip = tab.id === 'bots';
                        return (
                          <TouchableOpacity
                            key={tab.id}
                            style={[
                              styles.filterChip,
                              isBotChip && styles.filterChipBot,
                              active &&
                                (isBotChip
                                  ? styles.filterChipBotActive
                                  : styles.filterChipActive),
                            ]}
                            onPress={() => setVisitorFilter(tab.id)}
                            activeOpacity={0.8}>
                            <Text
                              style={[
                                styles.filterChipText,
                                isBotChip && { color: '#3730A3' },
                                active && styles.filterChipTextActive,
                              ]}>
                              {tab.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {filteredVisitors.length === 0 ? (
                      <View style={styles.emptyBox}>
                        <Text style={styles.emptyBoxTitle}>
                          Chưa có khách truy cập nào khớp với bộ lọc này
                        </Text>
                        <Text style={styles.emptyBoxSub}>
                          Khi có khách mới mở web từ điện thoại hoặc máy tính khác, hồ sơ thiết bị, sản phẩm họ bấm xem và thời gian ở lại sẽ hiện chi tiết ngay tại đây.
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.logList}>
                        {filteredVisitors
                          .slice(0, 50)
                          .map((profile, idx) => renderVisitorCard(profile, idx))}
                      </View>
                    )}
                  </>
                ) : (
                  <>
                    {/* IP Blocklist Management inside Technical Security Tab */}
                    <View style={styles.inlineBlocklistBox}>
                      <View style={styles.sectionTitleWrap}>
                        <Lock size={16} color="#B91C1C" />
                        <Text style={styles.inlineBlockTitle}>
                          Danh sách chặn IP thủ công ({blocklist.length})
                        </Text>
                      </View>

                      <View style={[styles.blockInputRow, { marginTop: 8 }]}>
                        <TextInput
                          style={[
                            styles.blockInput,
                            isMobile ? { width: '100%' } : { flex: 1, minWidth: 140 },
                          ]}
                          placeholder="Nhập IP cần chặn (VD: 103.199.x.x)"
                          placeholderTextColor={COLORS.lightText}
                          value={manualIpInput}
                          onChangeText={setManualIpInput}
                          autoCapitalize="none"
                        />
                        <TextInput
                          style={[
                            styles.blockInput,
                            isMobile ? { width: '100%' } : { flex: 1.4, minWidth: 170 },
                          ]}
                          placeholder="Lý do chặn (tùy chọn)"
                          placeholderTextColor={COLORS.lightText}
                          value={manualReasonInput}
                          onChangeText={setManualReasonInput}
                        />
                        <TouchableOpacity
                          style={[
                            styles.blockAddBtn,
                            isMobile && { width: '100%' },
                          ]}
                          onPress={handleManualBlockIp}
                          activeOpacity={0.8}>
                          <Ban size={14} color={COLORS.white} />
                          <Text style={styles.blockAddBtnText}>Chặn IP</Text>
                        </TouchableOpacity>
                      </View>

                      {blocklist.length > 0 && (
                        <View style={styles.blockedListWrap}>
                          {blocklist.map((b) => (
                            <View key={b.id} style={styles.blockedItemRow}>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={styles.blockedIpText}>
                                  ⛔ {b.ip}
                                </Text>
                                <Text style={styles.blockedReasonText}>
                                  {b.reason} • {formatAuditTime(b.createdAt)}
                                </Text>
                              </View>
                              <TouchableOpacity
                                style={styles.unblockBtn}
                                onPress={() => handleToggleBlockIp(b.ip)}
                                activeOpacity={0.8}>
                                <Text style={styles.unblockBtnText}>
                                  Bỏ chặn
                                </Text>
                              </TouchableOpacity>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>

                    {/* Raw Event Filter Tabs */}
                    <View style={styles.filterTabsRow}>
                      {(
                        [
                          { id: 'all', label: `Tất cả (${filteredLogs.length})` },
                          {
                            id: 'shopping',
                            label: '🧶 Xem SP / Giỏ hàng / Chat',
                          },
                          {
                            id: 'alerts',
                            label: `⚠️ Cảnh báo / Bot (${alertCount})`,
                          },
                          { id: 'auth', label: '🔑 Đăng nhập / ĐK' },
                          { id: 'orders', label: '🎉 Đơn hàng' },
                          { id: 'visits', label: '👣 Chuyển trang' },
                        ] as { id: LogFilter; label: string }[]
                      ).map((tab) => {
                        const active = filter === tab.id;
                        return (
                          <TouchableOpacity
                            key={tab.id}
                            style={[
                              styles.filterChip,
                              active && styles.filterChipActive,
                            ]}
                            onPress={() => setFilter(tab.id)}
                            activeOpacity={0.8}>
                            <Text
                              style={[
                                styles.filterChipText,
                                active && styles.filterChipTextActive,
                              ]}>
                              {tab.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {filteredLogs.length === 0 ? (
                      <Text style={styles.emptyHintText}>
                        Không có bản ghi nhật ký kỹ thuật nào khớp với bộ lọc hiện tại.
                      </Text>
                    ) : (
                      <View style={styles.logList}>
                        {filteredLogs.slice(0, 80).map((item) => {
                          const badge = getEventLabel(item.eventType);
                          const isBlocked = blockedIpSet.has(item.ip);
                          const detailKeys = Object.keys(item.details || {});

                          return (
                            <View
                              key={item.id}
                              style={[
                                styles.logCard,
                                item.severity === 'CRITICAL' &&
                                  styles.logCardCritical,
                                item.severity === 'WARNING' &&
                                  styles.logCardWarning,
                              ]}>
                              <View style={styles.logTopRow}>
                                <View
                                  style={[
                                    styles.eventBadge,
                                    { backgroundColor: badge.bg },
                                  ]}>
                                  <Text
                                    style={[
                                      styles.eventBadgeText,
                                      { color: badge.color },
                                    ]}>
                                    {badge.label}
                                  </Text>
                                </View>
                                <View style={styles.timeRow}>
                                  <Clock size={12} color={COLORS.mediumText} />
                                  <Text style={styles.timeText}>
                                    {formatAuditTime(item.timestamp)}
                                  </Text>
                                </View>
                              </View>

                              <View style={styles.logGrid}>
                                <View style={styles.logField}>
                                  <Globe size={13} color={COLORS.primary} style={{ flexShrink: 0 }} />
                                  <Text style={styles.logFieldLabel}>
                                    IP & Mạng:
                                  </Text>
                                  <Text style={styles.logFieldValueBold}>
                                    {item.ip}
                                  </Text>
                                  {item.ip && item.ip !== 'unknown' && (
                                    <TouchableOpacity
                                      style={styles.copyIpBtn}
                                      onPress={() => handleCopyIp(item.ip, `log_${item.id}`)}
                                      activeOpacity={0.75}
                                      accessibilityLabel="Sao chép địa chỉ IP">
                                      {copiedIpKey === `log_${item.id}` ? (
                                        <Check size={11} color="#15803D" />
                                      ) : (
                                        <Copy size={11} color="#5C4332" />
                                      )}
                                    </TouchableOpacity>
                                  )}
                                  <Text style={styles.logFieldSub}>
                                    ({item.location}
                                    {item.asn ? ` • ${item.asn}` : ''})
                                  </Text>
                                </View>

                                <View style={styles.logField}>
                                  <Activity size={13} color={COLORS.primary} />
                                  <Text style={styles.logFieldLabel}>
                                    Đường dẫn:
                                  </Text>
                                  <Text style={styles.logFieldValue}>
                                    [{item.method}] {item.path}
                                  </Text>
                                </View>

                                <View style={styles.logField}>
                                  <Shield size={13} color={COLORS.primary} />
                                  <Text style={styles.logFieldLabel}>
                                    Khách:
                                  </Text>
                                  <Text style={styles.logFieldValue}>
                                    {item.customerName
                                      ? `${item.customerName} (${item.userEmail})`
                                      : item.userEmail}
                                    {item.customerPhone
                                      ? ` • ${item.customerPhone}`
                                      : ''}
                                  </Text>
                                </View>

                                <View style={styles.logField}>
                                  <Smartphone size={13} color={COLORS.primary} />
                                  <Text style={styles.logFieldLabel}>
                                    Thiết bị:
                                  </Text>
                                  <Text
                                    style={styles.logFieldSub}
                                    numberOfLines={2}>
                                    {parseFriendlyDeviceLabel(
                                      item.userAgent,
                                      item.screenSize
                                    )}
                                  </Text>
                                </View>
                              </View>

                              {detailKeys.length > 0 && (
                                <View style={styles.detailsBox}>
                                  <Text style={styles.detailsText}>
                                    Chi tiết: {JSON.stringify(item.details)}
                                  </Text>
                                </View>
                              )}

                              <View style={styles.logBottomActions}>
                                {(() => {
                                  const srcBadge =
                                    classifyAuditEntryTrafficSource(item);
                                  return (
                                    <View
                                      style={{
                                        flex: 1,
                                        minWidth: 0,
                                        gap: 3,
                                      }}>
                                      <View
                                        style={{
                                          alignSelf: 'flex-start',
                                          backgroundColor: srcBadge.bg,
                                          paddingHorizontal: 9,
                                          paddingVertical: 4,
                                          borderRadius: 999,
                                        }}>
                                        <Text
                                          style={{
                                            fontSize: 11,
                                            fontWeight: '800',
                                            color: srcBadge.color,
                                          }}>
                                          {srcBadge.badgeLabel}
                                        </Text>
                                      </View>
                                    </View>
                                  );
                                })()}
                                {item.ip && item.ip !== 'unknown' && (
                                  <TouchableOpacity
                                    style={[
                                      styles.ipActionBtn,
                                      isBlocked && styles.ipActionBtnUnblock,
                                    ]}
                                    onPress={() => handleToggleBlockIp(item.ip)}
                                    activeOpacity={0.8}>
                                    <Ban
                                      size={12}
                                      color={isBlocked ? '#15803D' : '#B91C1C'}
                                    />
                                    <Text
                                      style={[
                                        styles.ipActionBtnText,
                                        isBlocked && { color: '#15803D' },
                                      ]}>
                                      {isBlocked
                                        ? 'Bỏ chặn IP này'
                                        : 'Chặn IP này'}
                                    </Text>
                                  </TouchableOpacity>
                                )}
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    )}
                  </>
                )}
              </View>
            </>
          )}

          {/* Privacy Policy Content */}
          <View style={[styles.content, isMobile && styles.cardMobile]}>
            <Text style={styles.policyHeaderTitle}>
              Chính Sách Quyền Riêng Tư & Bảo Vệ Dữ Liệu
            </Text>
            <Text style={styles.paragraph}>
              Tiệm Cuộn Len cam kết tôn trọng và bảo vệ quyền riêng tư của khách hàng.
              Chúng tôi chỉ thu thập những thông tin cần thiết để xử lý đơn hàng, giao
              nhận sản phẩm và chăm sóc khách hàng tốt nhất.
            </Text>

            <Text style={styles.subheading}>1. Thông tin thu thập</Text>
            <Text style={styles.paragraph}>
              - Họ tên, email, số điện thoại và địa chỉ giao hàng khi bạn đặt đơn.{'\n'}
              - Lịch sử đơn hàng và danh sách sản phẩm yêu thích của bạn tại tiệm.
            </Text>

            <Text style={styles.subheading}>2. Mục đích sử dụng & Cam kết bảo mật</Text>
            <Text style={styles.paragraph}>
              - Xác nhận đơn hàng, thông báo tình trạng vận chuyển và hỗ trợ đổi trả.{'\n'}
              - Thông tin cá nhân của khách hàng được bảo mật tuyệt đối và không chia sẻ
              cho bên thứ ba ngoài đơn vị vận chuyển phục vụ giao đơn hàng của bạn.
            </Text>

            <Text style={styles.subheading}>
              3. Tuyên bố quyền sở hữu & Bản quyền tác giả
            </Text>
            <Text style={styles.paragraph}>
              - Toàn bộ tên thương hiệu, logo, hình ảnh chụp mẫu sản phẩm len thủ công,
              hoa kẽm nhung, thiết kế giao diện và nội dung mô tả trên website{' '}
              https://www.tiemcuonlen.shop và Fanpage chính thức đều thuộc quyền sở hữu
              trí tuệ và bản quyền của Tiệm Cuộn Len.{'\n'}
              - Nghiêm cấm mọi hành vi sao chép, cắt ghép hình ảnh sản phẩm hoặc giả mạo
              thương hiệu Tiệm Cuộn Len dưới mọi hình thức khi chưa có sự đồng ý bằng
              văn bản.
            </Text>

            <Text style={styles.subheading}>4. Thông tin liên hệ chính thức</Text>
            <Text style={styles.paragraph}>
              Nếu bạn có câu hỏi về chính sách quyền riêng tư, bản quyền hoặc cần hỗ trợ
              đơn hàng, vui lòng liên hệ:{'\n'}
              - Đơn vị chủ quản: Tiệm Cuộn Len — Quà Tặng Handmade{'\n'}
              - Website chính thức: https://www.tiemcuonlen.shop{'\n'}
              - Hotline / Zalo: 0775 111 750{'\n'}
              - Email: tiemcuonlen@gmail.com
            </Text>
          </View>

          <View style={{ height: 60 }} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    width: '100%',
    maxWidth: '100%',
    backgroundColor: COLORS.cream,
    overflow: 'hidden',
    ...WEB_OVERFLOW_X_HIDDEN,
  },
  scroll: {
    flex: 1,
    width: '100%',
    maxWidth: '100%',
    ...WEB_OVERFLOW_X_HIDDEN,
  },
  scrollContent: {
    paddingBottom: 40,
    width: '100%',
    maxWidth: '100%',
    ...WEB_OVERFLOW_X_HIDDEN,
  },
  container: {
    width: '100%',
    maxWidth: 980,
    alignSelf: 'center',
    overflow: 'hidden',
    ...WEB_OVERFLOW_X_HIDDEN,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: 8,
    minWidth: 0,
  },
  headerMobile: {
    paddingHorizontal: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.small,
  },
  homeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.small,
  },
  refreshIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...SHADOWS.small,
  },
  headerTitle: {
    flex: 1,
    minWidth: 0,
    textAlign: 'center',
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.darkText,
  },
  headerTitleMobile: {
    fontSize: 15,
  },
  cardMobile: {
    marginHorizontal: 12,
  },
  cardInnerMobile: {
    marginHorizontal: 12,
    padding: 12,
  },
  shieldBanner: {
    backgroundColor: '#F4FBF6',
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    minWidth: 0,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  shieldBannerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    minWidth: 0,
  },
  shieldIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  shieldTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#14532D',
    ...WEB_WRAP_TEXT,
  },
  shieldSub: {
    fontSize: 12,
    color: '#166534',
    marginTop: 2,
    fontWeight: '600',
    lineHeight: 17,
    ...WEB_BREAK_ALL,
  },
  adminFilterToggleRow: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    width: '100%',
    minWidth: 0,
  },
  adminExcludePill: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    maxWidth: '100%',
    flexShrink: 1,
    minWidth: 0,
  },
  adminExcludePillActive: {
    backgroundColor: '#15803D',
    borderColor: '#15803D',
  },
  adminExcludeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#166534',
    lineHeight: 17,
    textAlign: 'left',
    flexShrink: 1,
    minWidth: 0,
    ...WEB_WRAP_TEXT,
  },
  botExcludePill: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    maxWidth: '100%',
    flexShrink: 1,
    minWidth: 0,
  },
  botExcludePillActive: {
    backgroundColor: '#4338CA',
    borderColor: '#4338CA',
  },
  botExcludeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#3730A3',
    lineHeight: 17,
    textAlign: 'left',
    flexShrink: 1,
    minWidth: 0,
    ...WEB_WRAP_TEXT,
  },

  /* Metrics Grid */
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    minWidth: 0,
  },
  metricCard: {
    flex: 1,
    minWidth: 96,
    backgroundColor: COLORS.white,
    borderRadius: 15,
    paddingVertical: 11,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#EADFD2',
    ...SHADOWS.small,
  },
  metricCardSelected: {
    borderColor: COLORS.primary,
    backgroundColor: '#FAF4EC',
  },
  metricValue: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.darkText,
    marginTop: 4,
  },
  metricLabel: {
    fontSize: 11,
    color: COLORS.mediumText,
    fontWeight: '700',
    marginTop: 2,
    textAlign: 'center',
  },

  /* Cards */
  adminCard: {
    backgroundColor: COLORS.white,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: '#EADFD2',
    minWidth: 0,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
    minWidth: 0,
  },
  sectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.darkText,
    flexShrink: 1,
    minWidth: 0,
    ...WEB_WRAP_TEXT,
  },

  /* Top Viewed Products */
  topProductsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    minWidth: 0,
  },
  topProductPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 220,
    maxWidth: '100%',
    backgroundColor: '#FFFDF9',
    borderWidth: 1,
    borderColor: '#EDE0D1',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  topProductPillMobile: {
    minWidth: '100%',
    flex: 0,
    width: '100%',
  },
  topProductRank: {
    fontSize: 13,
    fontWeight: '900',
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    flexShrink: 0,
  },
  topProductName: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.darkText,
    ...WEB_WRAP_TEXT,
  },
  topProductMeta: {
    fontSize: 11.5,
    color: COLORS.mediumText,
    marginTop: 1,
    ...WEB_WRAP_TEXT,
  },

  /* Traffic Source Cards */
  trafficCardsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    width: '100%',
    minWidth: 0,
  },
  trafficSourceBox: {
    flex: 1,
    minWidth: 0,
    maxWidth: '100%',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
    overflow: 'hidden',
  },
  trafficSourceBoxMobile: {
    padding: 10,
    gap: 3,
    ...(Platform.OS !== 'web' ? { flex: 0, width: '48%' } : {}),
  },
  trafficCountText: {
    fontSize: 20,
    fontWeight: '900',
  },
  trafficCountTextMobile: {
    fontSize: 17,
  },
  trafficTitleText: {
    fontSize: 12,
    fontWeight: '800',
    ...WEB_WRAP_TEXT,
  },
  trafficTitleTextMobile: {
    fontSize: 11.5,
    lineHeight: 15,
  },
  trafficDescText: {
    fontSize: 11,
    lineHeight: 15,
    ...WEB_WRAP_TEXT,
  },
  trafficDescTextMobile: {
    fontSize: 10.5,
    lineHeight: 14,
  },

  /* Mode Switcher */
  modeSwitchBar: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: 6,
    marginBottom: 12,
    backgroundColor: '#F5EFE6',
    padding: 4,
    borderRadius: 14,
    minWidth: 0,
    width: '100%',
  },
  modeSwitchBtn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  modeSwitchBtnMobile: {
    paddingVertical: 8,
    paddingHorizontal: 6,
    gap: 5,
  },
  modeSwitchBtnActive: {
    backgroundColor: '#3D2B1F',
    ...SHADOWS.small,
  },
  modeSwitchText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.darkText,
    flexShrink: 1,
  },
  modeSwitchTextMobile: {
    fontSize: 11.5,
  },
  modeSwitchTextActive: {
    color: COLORS.white,
  },

  toolbarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    minWidth: 0,
  },
  headerActionBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  smallActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F6F1EA',
    borderWidth: 1,
    borderColor: '#E5D8C8',
  },
  clearLogsBtn: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  smallActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },

  /* Visitor Profile Card */
  visitorCard: {
    backgroundColor: '#FCF9F5',
    borderRadius: 16,
    padding: 13,
    borderWidth: 1.5,
    borderColor: '#E6DDD0',
    gap: 10,
    minWidth: 0,
    maxWidth: '100%',
    overflow: 'hidden',
  },
  visitorCardBot: {
    backgroundColor: '#F8FAFF',
    borderColor: '#C7D2FE',
  },
  visitorCardOrdered: {
    backgroundColor: '#F6FEF9',
    borderColor: '#86EFAC',
  },
  visitorCardHotLead: {
    backgroundColor: '#FFFDF5',
    borderColor: '#FCD34D',
  },
  visitorHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    minWidth: 0,
  },
  visitorIdentityLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  visitorAvatar: {
    position: 'relative',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  visitorAvatarEmoji: {
    fontSize: 18,
  },
  visitorOnlineDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#16A34A',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  visitorNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    minWidth: 0,
  },
  visitorNameText: {
    fontSize: 14.5,
    fontWeight: '900',
    color: COLORS.darkText,
    flexShrink: 1,
    ...WEB_WRAP_TEXT,
  },
  onlinePill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  onlinePillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#15803D',
  },
  returningPill: {
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  returningPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#6D28D9',
  },
  visitorSubMeta: {
    fontSize: 12,
    color: COLORS.mediumText,
    fontWeight: '600',
    marginTop: 2,
    ...WEB_WRAP_TEXT,
  },
  visitorRightTimeBox: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  visitorRightTimeBoxMobile: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  visitorRelativeTime: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  visitorExactTime: {
    fontSize: 11,
    color: COLORS.lightText,
    marginTop: 1,
  },

  contactBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minWidth: 0,
  },
  contactItemsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  contactInlineItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '100%',
    minWidth: 0,
  },
  contactValueBold: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#065F46',
    flexShrink: 1,
    ...WEB_BREAK_ALL,
  },
  contactValueText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#047857',
    flexShrink: 1,
    ...WEB_BREAK_ALL,
  },

  badgesWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    width: '100%',
    minWidth: 0,
  },
  botFlagPill: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    maxWidth: '100%',
    flexShrink: 1,
    minWidth: 0,
  },
  botFlagPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#3730A3',
    flexShrink: 1,
    minWidth: 0,
    lineHeight: 16,
    ...WEB_WRAP_TEXT,
  },
  stagePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    maxWidth: '100%',
    flexShrink: 1,
    minWidth: 0,
  },
  stagePillText: {
    fontSize: 11.5,
    fontWeight: '800',
    flexShrink: 1,
    ...WEB_WRAP_TEXT,
  },
  durationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3EFEA',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    maxWidth: '100%',
    flexShrink: 1,
    minWidth: 0,
  },
  networkPill: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    backgroundColor: '#F3EFEA',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    maxWidth: '100%',
    flexShrink: 1,
    minWidth: 0,
  },
  durationPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5C4332',
    flexShrink: 1,
    minWidth: 0,
    ...WEB_WRAP_TEXT,
  },
  networkIpText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5C4332',
    lineHeight: 16,
    flexShrink: 1,
    minWidth: 0,
    ...WEB_BREAK_ALL,
  },
  copyIpBtn: {
    padding: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderWidth: 1,
    borderColor: '#DFD2C3',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  /* Product Interest Summary inside Visitor Card */
  interestBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#EBE0D2',
    gap: 8,
    minWidth: 0,
    maxWidth: '100%',
    overflow: 'hidden',
  },
  interestGroup: {
    gap: 5,
    minWidth: 0,
    maxWidth: '100%',
  },
  interestLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#78350F',
    ...WEB_WRAP_TEXT,
  },
  productChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    minWidth: 0,
    maxWidth: '100%',
  },
  viewedProdChip: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    maxWidth: '100%',
    flexShrink: 1,
    minWidth: 0,
  },
  viewedProdName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#78350F',
    lineHeight: 17,
    flexShrink: 1,
    ...WEB_WRAP_TEXT,
  },
  viewedProdDwell: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  cartProdChip: {
    alignSelf: 'flex-start',
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    maxWidth: '100%',
    flexShrink: 1,
    minWidth: 0,
  },
  cartProdText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0369A1',
    lineHeight: 17,
    flexShrink: 1,
    ...WEB_WRAP_TEXT,
  },
  orderProdChip: {
    alignSelf: 'flex-start',
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    maxWidth: '100%',
    flexShrink: 1,
    minWidth: 0,
  },
  orderProdText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#15803D',
    lineHeight: 17,
    flexShrink: 1,
    ...WEB_WRAP_TEXT,
  },

  visitorFooterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(61,43,31,0.08)',
    minWidth: 0,
  },
  timelineToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    flexShrink: 1,
    minWidth: 0,
  },
  timelineToggleText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
    flexShrink: 1,
    ...WEB_WRAP_TEXT,
  },

  /* Timeline Steps */
  timelineContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: '#E8DDD0',
    gap: 2,
    minWidth: 0,
    maxWidth: '100%',
    overflow: 'hidden',
  },
  timelineHeaderTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.darkText,
    marginBottom: 8,
    ...WEB_WRAP_TEXT,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    minWidth: 0,
  },
  timelineLeftRail: {
    width: 24,
    alignItems: 'center',
    flexShrink: 0,
  },
  timelineDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F5EFE6',
    borderWidth: 1,
    borderColor: '#DFCBB5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineVerticalLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#E8DDD0',
    minHeight: 12,
  },
  timelineContentBox: {
    flex: 1,
    minWidth: 0,
    paddingBottom: 10,
  },
  timelineStepHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    minWidth: 0,
  },
  timelineStepTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.darkText,
    lineHeight: 17,
    ...WEB_WRAP_TEXT,
  },
  timelineStepTime: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.lightText,
    flexShrink: 0,
  },
  timelineStepSub: {
    fontSize: 11.5,
    color: COLORS.mediumText,
    marginTop: 2,
    lineHeight: 16,
    ...WEB_WRAP_TEXT,
  },

  emptyBox: {
    backgroundColor: '#FAF6F0',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EADFD2',
  },
  emptyBoxTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.darkText,
    textAlign: 'center',
  },
  emptyBoxSub: {
    fontSize: 12.5,
    color: COLORS.mediumText,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },

  /* Technical Blocklist & Raw Logs */
  inlineBlocklistBox: {
    backgroundColor: '#FFFDFB',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#F3D8D8',
    marginBottom: 12,
    minWidth: 0,
    overflow: 'hidden',
  },
  inlineBlockTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#991B1B',
    flexShrink: 1,
  },
  blockInputRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
    minWidth: 0,
  },
  blockInput: {
    backgroundColor: '#FAF6F0',
    borderWidth: 1,
    borderColor: '#E2D6C5',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 16,
    color: COLORS.darkText,
    minWidth: 0,
  },
  blockAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#B91C1C',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  blockAddBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
  },
  blockedListWrap: {
    gap: 8,
    marginTop: 4,
    minWidth: 0,
  },
  blockedItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minWidth: 0,
  },
  blockedIpText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#991B1B',
    ...WEB_BREAK_ALL,
  },
  blockedReasonText: {
    fontSize: 11.5,
    color: '#7F1D1D',
    marginTop: 2,
    ...WEB_WRAP_TEXT,
  },
  unblockBtn: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    flexShrink: 0,
  },
  unblockBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B91C1C',
  },
  filterTabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
    minWidth: 0,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F5EFE6',
    borderWidth: 1,
    borderColor: '#E6DDD0',
    maxWidth: '100%',
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterChipBot: {
    backgroundColor: '#EEF2FF',
    borderColor: '#C7D2FE',
  },
  filterChipBotActive: {
    backgroundColor: '#4338CA',
    borderColor: '#4338CA',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.mediumText,
  },
  filterChipTextActive: {
    color: COLORS.white,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FAF6F0',
    borderWidth: 1,
    borderColor: '#E2D6C5',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginBottom: 12,
    minWidth: 0,
    maxWidth: '100%',
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: COLORS.darkText,
    minWidth: 0,
  },
  emptyHintText: {
    fontSize: 13,
    color: COLORS.mediumText,
    fontStyle: 'italic',
    paddingVertical: 8,
  },
  logList: {
    gap: 12,
    minWidth: 0,
  },
  logCard: {
    backgroundColor: '#FCF9F5',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E6DDD0',
    gap: 8,
    minWidth: 0,
    maxWidth: '100%',
    overflow: 'hidden',
  },
  logCardWarning: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  logCardCritical: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  logTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    minWidth: 0,
  },
  eventBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    maxWidth: '100%',
    flexShrink: 1,
  },
  eventBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    ...WEB_WRAP_TEXT,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeText: {
    fontSize: 11.5,
    color: COLORS.mediumText,
    fontWeight: '600',
  },
  logGrid: {
    gap: 5,
    minWidth: 0,
  },
  logField: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    minWidth: 0,
  },
  logFieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.mediumText,
  },
  logFieldValueBold: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.darkText,
    flexShrink: 1,
    ...WEB_BREAK_ALL,
  },
  logFieldValue: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.darkText,
    flexShrink: 1,
    ...WEB_BREAK_ALL,
  },
  logFieldSub: {
    fontSize: 11.5,
    color: COLORS.mediumText,
    flexShrink: 1,
    ...WEB_WRAP_TEXT,
  },
  detailsBox: {
    backgroundColor: 'rgba(61,43,31,0.05)',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
    minWidth: 0,
    maxWidth: '100%',
    overflow: 'hidden',
  },
  detailsText: {
    fontSize: 11.5,
    color: '#4B382A',
    fontFamily: 'monospace',
    ...WEB_BREAK_ALL,
  },
  logBottomActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(61,43,31,0.08)',
    minWidth: 0,
  },
  ipActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    flexShrink: 0,
  },
  ipActionBtnUnblock: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  ipActionBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#B91C1C',
  },
  content: {
    backgroundColor: COLORS.white,
    marginHorizontal: SPACING.lg,
    borderRadius: 18,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: '#EADFD2',
    minWidth: 0,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  policyHeaderTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.darkText,
    marginBottom: 8,
  },
  subheading: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: SPACING.md,
    marginBottom: SPACING.xs,
  },
  paragraph: {
    fontSize: 13.5,
    lineHeight: 21,
    color: COLORS.mediumText,
  },
});
