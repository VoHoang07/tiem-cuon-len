import { useAuth } from '@/store/AuthContext';
import {
    getAllPromoVouchers,
    getSavedWalletCodes,
    saveAdminPromoVouchers,
    saveVoucherToWallet,
    subscribePromoChanges,
    type PromoVoucher,
} from '@/utils/promoEngine';
import { Check, Clock, ShieldCheck, Sparkles, Tag } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    useWindowDimensions,
    type ViewStyle,
} from 'react-native';

const EDITORIAL_SERIF_FONT = Platform.select({
  web: "'Playfair Display', 'Lora', Georgia, 'Times New Roman', serif",
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
});

function getRemainingCountdown() {
  const now = new Date();
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);
  const diffSec = Math.max(0, Math.floor((endOfDay.getTime() - now.getTime()) / 1000));
  const hours = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');
  return { hours, mins, secs };
}

function getTicketAccent(code: string) {
  switch (code) {
    case 'VIP20K':
      return {
        stripe: '#7C4D34',
        badgeBg: '#F4ECE1',
        badgeColor: '#6B442A',
        btnBg: '#6B442A',
      };
    case 'TIEMLEN10K':
      return {
        stripe: '#8C6244',
        badgeBg: '#F4ECE1',
        badgeColor: '#6B442A',
        btnBg: '#6B442A',
      };
    default:
      return {
        stripe: '#6B442A',
        badgeBg: '#F4ECE1',
        badgeColor: '#6B442A',
        btnBg: '#6B442A',
      };
  }
}

export function GrandOpeningPromoSection() {
  const { role } = useAuth();
  const isAdmin = role === 'admin';
  const { width: rawWidth } = useWindowDimensions();
  const windowWidth =
    rawWidth > 0
      ? rawWidth
      : typeof window !== 'undefined' && window.innerWidth > 0
      ? window.innerWidth
      : 1024;
  const isMobile = windowWidth < 640;

  const [vouchers, setVouchers] = useState<PromoVoucher[]>(() =>
    getAllPromoVouchers()
  );
  const [savedCodes, setSavedCodes] = useState<string[]>(() =>
    getSavedWalletCodes()
  );
  const [justClaimedCode, setJustClaimedCode] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(() => getRemainingCountdown());

  useEffect(() => {
    const unsub = subscribePromoChanges(() => {
      setVouchers(getAllPromoVouchers());
      setSavedCodes(getSavedWalletCodes());
    });
    return unsub;
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown(getRemainingCountdown());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const visibleVouchers = isAdmin
    ? vouchers
    : vouchers.filter((v) => v.active);

  if (visibleVouchers.length === 0) return null;

  const handleClaimVoucher = (code: string) => {
    const next = saveVoucherToWallet(code);
    setSavedCodes(next);
    setJustClaimedCode(code);
    setTimeout(() => {
      setJustClaimedCode((prev) => (prev === code ? null : prev));
    }, 2600);
  };

  const handleToggleAdminActive = (code: string) => {
    const next = vouchers.map((v) =>
      v.code === code ? { ...v, active: !v.active } : v
    );
    setVouchers(next);
    saveAdminPromoVouchers(next);
  };

  const renderHorizontalTicket = (v: PromoVoucher) => {
    const isSaved = savedCodes.includes(v.code);
    const accent = getTicketAccent(v.code);

    return (
      <View
        key={v.code}
        style={[
          styles.ticketCard,
          isMobile ? styles.ticketCardMobile : styles.ticketCardDesktop,
          !v.active && { opacity: 0.55 },
        ]}>
        {/* Left Accent Spine */}
        <View style={[styles.ticketSpine, { backgroundColor: accent.stripe }]} />

        {/* Left Side: Discount Info + Code + Min Spend (Clean & Concise) */}
        <View style={[styles.ticketLeft, isMobile && styles.ticketLeftMobile]}>
          <View style={styles.ticketTopMeta}>
            <Text style={styles.ticketTitle} numberOfLines={1}>
              {v.title}
            </Text>
            <View style={[styles.badgePill, { backgroundColor: accent.badgeBg }]}>
              <Text style={[styles.badgePillText, { color: accent.badgeColor }]}>
                {v.badge}
              </Text>
            </View>
            {isAdmin && (
              <TouchableOpacity
                style={[
                  styles.adminDotPill,
                  v.active ? styles.adminDotOn : styles.adminDotOff,
                ]}
                onPress={() => handleToggleAdminActive(v.code)}
                activeOpacity={0.8}>
                <Text
                  style={{
                    fontSize: 9.5,
                    fontWeight: '800',
                    color: v.active ? '#065F46' : '#991B1B',
                  }}>
                  {v.active ? '● Bật' : '○ Tắt'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.ticketSubMeta}>
            <Tag size={11} color="#8A6F5A" />
            <Text style={styles.ticketSubText} numberOfLines={1}>
              Đơn từ {Math.round(v.minOrderSubtotal / 1000)}k
            </Text>
            <Text style={styles.ticketMetaDot}>•</Text>
            <View style={styles.codeInlinePill}>
              <Text style={styles.codeMono}>{v.code}</Text>
            </View>
          </View>
        </View>

        {/* Perforated Paper Ticket Tear Line (dashed vertical divider + top/bottom notches) */}
        <View style={styles.ticketPerforation}>
          <View style={styles.notchTop} />
          <View style={styles.dashedLine} />
          <View style={styles.notchBottom} />
        </View>

        {/* Right Stub: Compact Coffee-Brown Save Button (#6B442A, hover #573520) */}
        <View style={[styles.ticketStub, isMobile && styles.ticketStubMobile]}>
          <Pressable
            style={({ hovered, pressed }: any) => [
              styles.claimBtn,
              isSaved
                ? styles.claimBtnSaved
                : { backgroundColor: hovered ? '#573520' : accent.btnBg },
              pressed && { opacity: 0.9 },
            ]}
            onPress={() => handleClaimVoucher(v.code)}>
            {isSaved ? (
              <>
                <Check size={12} color="#3E6B52" strokeWidth={2.6} />
                <Text style={styles.claimBtnTextSaved}>
                  {justClaimedCode === v.code ? 'Đã lưu!' : 'Đã lưu'}
                </Text>
              </>
            ) : (
              <Text style={styles.claimBtnTextDefault}>Lưu mã</Text>
            )}
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, isMobile && styles.containerMobile]}>
      {/* Compact Single-Row Header: Title + Countdown */}
      <View style={[styles.headerRow, styles.headerRowAbove]}>
        <View style={styles.titleLineRow}>
          <Sparkles size={15} color="#6B442A" />
          <Text style={[styles.sectionTitle, isMobile && styles.sectionTitleMobile]}>
            Ưu đãi đặc biệt
          </Text>
          {isAdmin && (
            <View style={styles.adminSafePill}>
              <ShieldCheck size={11} color="#065F46" />
              <Text style={styles.adminSafePillText}>1 lần • Không gộp Combo</Text>
            </View>
          )}
        </View>

        <View style={styles.countdownBox}>
          <Clock size={12} color="#6B442A" />
          {!isMobile && <Text style={styles.countdownLabel}>Kết thúc sau</Text>}
          <View style={styles.timePills}>
            <View style={styles.timeBlock}>
              <Text style={styles.timeDigits}>{countdown.hours}</Text>
            </View>
            <Text style={styles.timeSep}>:</Text>
            <View style={styles.timeBlock}>
              <Text style={styles.timeDigits}>{countdown.mins}</Text>
            </View>
            <Text style={styles.timeSep}>:</Text>
            <View style={styles.timeBlock}>
              <Text style={styles.timeDigits}>{countdown.secs}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Horizontal Paper Tickets: 2 Columns on Desktop/Tablet, Stacked on Mobile */}
      <View style={isMobile ? styles.mobileStackGrid : styles.desktopTwoColGrid}>
        {visibleVouchers.map(renderHorizontalTicket)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Flush with max-w-6xl px-6 (24px desktop, 12px mobile) — ~40% more compact vertically
  container: {
    paddingHorizontal: 24,
    marginTop: 14,
    marginBottom: 8,
    gap: 10,
    overflow: 'visible',
  },
  containerMobile: {
    paddingHorizontal: 12,
    marginTop: 10,
    marginBottom: 6,
    gap: 8,
  },
  headerRowAbove: {
    position: 'relative',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  titleLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  sectionTitle: {
    fontFamily: EDITORIAL_SERIF_FONT,
    fontSize: 20,
    fontWeight: '700',
    color: '#2C1E16',
    letterSpacing: -0.3,
  },
  sectionTitleMobile: {
    fontSize: 17.5,
  },
  adminSafePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  adminSafePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#065F46',
  },
  countdownBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.75)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
    ...Platform.select<ViewStyle>({
      web: { backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' } as any,
      default: {},
    }),
  },
  countdownLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B5344',
  },
  timePills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  timeBlock: {
    backgroundColor: '#2C1E16',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  timeDigits: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  timeSep: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#6B5344',
  },
  desktopTwoColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  mobileStackGrid: {
    flexDirection: 'column',
    gap: 8,
  },
  // Clean Cream-White Ticket Card (bg-white/85 backdrop-blur-sm border border-[#E2D5C3]/70)
  ticketCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.75)',
    minHeight: 74,
    overflow: 'hidden',
    shadowColor: '#3D2B1F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
    ...Platform.select<ViewStyle>({
      web: { backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' } as any,
      default: {},
    }),
  },
  ticketCardDesktop: {
    flex: 1,
    minWidth: 300,
  },
  ticketCardMobile: {
    width: '100%',
  },
  ticketSpine: {
    width: 4,
  },
  ticketLeft: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 11,
    justifyContent: 'center',
    gap: 5,
  },
  ticketLeftMobile: {
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  ticketTopMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  ticketTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#2C1E16',
    letterSpacing: -0.2,
  },
  badgePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgePillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  adminDotPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  adminDotOn: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  adminDotOff: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  ticketSubMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  ticketSubText: {
    fontSize: 12,
    color: '#6B5344',
    fontWeight: '500',
  },
  ticketMetaDot: {
    fontSize: 11,
    color: '#C2B1A3',
  },
  codeInlinePill: {
    backgroundColor: '#FAF7F2',
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  codeMono: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#2C1E16',
    letterSpacing: 0.4,
  },
  // Dashed paper tear divider with circular top/bottom punch cutouts
  ticketPerforation: {
    width: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  dashedLine: {
    flex: 1,
    width: 1,
    borderLeftWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(130, 112, 98, 0.34)',
    marginVertical: 7,
  },
  notchTop: {
    position: 'absolute',
    top: -6,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#F1E8DC',
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.75)',
  },
  notchBottom: {
    position: 'absolute',
    bottom: -6,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#F1E8DC',
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.75)',
  },
  ticketStub: {
    width: 112,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticketStubMobile: {
    width: 96,
    paddingHorizontal: 8,
  },
  claimBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    minWidth: 78,
    ...Platform.select<ViewStyle>({
      web: {
        transitionProperty: 'background-color, opacity',
        transitionDuration: '180ms',
        cursor: 'pointer',
      } as any,
      default: {},
    }),
  },
  claimBtnSaved: {
    backgroundColor: '#E3EFE6',
    borderWidth: 1,
    borderColor: 'rgba(62, 107, 82, 0.25)',
  },
  claimBtnTextDefault: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  claimBtnTextSaved: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#3E6B52',
  },
});
