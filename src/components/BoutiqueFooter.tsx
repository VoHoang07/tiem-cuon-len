import { PUBLIC_SHOP_URL, ShareModal } from '@/components/ShareModal';
import { BOTTOM_NAV_SPACER } from '@/constants/layout';
import { COLORS } from '@/constants/theme';
import { useAuth } from '@/store/AuthContext';
import { useChat } from '@/store/ChatContext';
import { useOrders } from '@/store/OrderContext';
import { useShop } from '@/store/ShopContext';
import { Category } from '@/types/product';
import { useRouter } from 'expo-router';
import {
    ArrowUp,
    Clock,
    CornerDownRight,
    Edit3,
    Gift,
    HelpCircle,
    MessageCircle,
    MessageSquare,
    Package,
    Palette,
    PlusCircle,
    Share2,
    ShieldCheck,
    ShoppingBag,
    Sparkles,
    Star,
    Trash2,
} from 'lucide-react-native';
import React from 'react';
import {
    Alert,
    Image,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
    type ViewStyle,
} from 'react-native';

const MAX_CONTAINER_WIDTH = 1152;
const EDITORIAL_SERIF_FONT = Platform.select({
  web: "'Playfair Display', 'Lora', Georgia, 'Times New Roman', serif",
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
});

interface BoutiqueFooterProps {
  onSelectCategory?: (category: Category) => void;
  onScrollToTop?: () => void;
}

export const BoutiqueFooter = React.memo(function BoutiqueFooter({
  onSelectCategory,
  onScrollToTop,
}: BoutiqueFooterProps) {
  const router = useRouter();
  const { user, role } = useAuth();
  const { openChat, conversations, unreadCount } = useChat();
  const {
    products,
    shopReviews,
    addShopReview,
    removeShopReview,
    replyToShopReview,
  } = useShop();
  const { orders } = useOrders();
  const isAdmin = role === 'admin';
  const [showShareModal, setShowShareModal] = React.useState(false);
  const [showShopReviewForm, setShowShopReviewForm] = React.useState(false);
  const [reviewerName, setReviewerName] = React.useState(user?.name || '');
  const [shopRating, setShopRating] = React.useState(5);
  const [shopComment, setShopComment] = React.useState('');
  const [reviewStatusMsg, setReviewStatusMsg] = React.useState<string | null>(null);
  const [replyingReviewId, setReplyingReviewId] = React.useState<string | null>(null);
  const [replyDraftText, setReplyDraftText] = React.useState('');

  React.useEffect(() => {
    if (user?.name && !reviewerName.trim()) {
      setReviewerName(user.name);
    }
  }, [user?.name, reviewerName]);

  const formatReviewDate = (raw?: string) => {
    if (!raw) return '';
    const d = new Date(raw);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('vi-VN');
    }
    return raw;
  };

  const avgShopRating = React.useMemo(() => {
    if (!shopReviews || shopReviews.length === 0) return '5.0';
    const sum = shopReviews.reduce((acc, r) => acc + (r.rating || 5), 0);
    return (sum / shopReviews.length).toFixed(1);
  }, [shopReviews]);

  const handleSubmitShopReview = () => {
    if (!shopComment.trim()) {
      Alert.alert('Thiếu nội dung', 'Vui lòng nhập đôi lời nhận xét về Tiệm nhé.');
      return;
    }
    const finalName = reviewerName.trim() || user?.name || 'Khách hàng Tiệm Len';
    addShopReview({
      id: `shop_rev_${Date.now()}`,
      userId: user?.email || user?.id || 'customer',
      userName: finalName,
      rating: shopRating,
      comment: shopComment.trim(),
      date: new Date().toISOString(),
    });
    setShopComment('');
    setShopRating(5);
    setShowShopReviewForm(false);
    setReviewStatusMsg('Cảm ơn bạn! Đánh giá đã được đăng lên trang chủ Tiệm Cuộn Len.');
    setTimeout(() => setReviewStatusMsg(null), 4000);
  };

  const handleSaveAdminReply = (revId: string) => {
    replyToShopReview(revId, replyDraftText.trim());
    setReplyingReviewId(null);
    setReplyDraftText('');
    setReviewStatusMsg('Đã lưu phản hồi của Tiệm cho đánh giá khách hàng.');
    setTimeout(() => setReviewStatusMsg(null), 3500);
  };

  const handleDeleteShopReview = (revId: string) => {
    removeShopReview(revId);
    if (replyingReviewId === revId) {
      setReplyingReviewId(null);
      setReplyDraftText('');
    }
    setReviewStatusMsg('Đã xoá đánh giá khỏi trang chủ.');
    setTimeout(() => setReviewStatusMsg(null), 3000);
  };

  const { width: rawWindowWidth } = useWindowDimensions();
  const windowWidth =
    rawWindowWidth > 0
      ? rawWindowWidth
      : typeof window !== 'undefined' && window.innerWidth > 0
      ? window.innerWidth
      : 1024;
  const isMobile = windowWidth < 768;

  const uniqueProductCount = React.useMemo(() => {
    const seen = new Set<string>();
    return products.filter((p) => {
      const k = p.name.trim().toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).length;
  }, [products]);

  const pendingOrdersCount = React.useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'Đang xử lý' ||
          (o.status as string) === 'awaiting_confirmation' ||
          (o.status as string) === 'pending'
      ).length,
    [orders]
  );

  const handleCategoryPress = (cat: Category) => {
    if (onSelectCategory) {
      onSelectCategory(cat);
    }
    if (onScrollToTop) {
      onScrollToTop();
    } else if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBackToTop = () => {
    if (onScrollToTop) {
      onScrollToTop();
    } else if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <View style={styles.rootFullWidth}>
      {/* Geometric Decorative Beige Big Circles floating behind Bespoke & Reviews */}
      <View style={styles.bottomCirclesLayer}>
        <View style={styles.bottomCircleFilled} />
        <View style={styles.bottomCircleRing} />
      </View>

      {/* 1. Seamless Transparent Bespoke Crochet / Admin Studio Section (Zero hard borders) */}
      <View style={styles.bespokeBand}>
        <View
          style={[
            styles.innerRail,
            styles.bespokeInner,
            isMobile && styles.innerRailMobile,
            isMobile && styles.bespokeInnerMobile,
          ]}>
          <View style={[styles.bespokeContentLeft, !isMobile && styles.bespokeContentLeftDesktop]}>
            <View style={styles.eyebrowRow}>
              <Sparkles size={12} color="#6B442A" />
              <Text style={styles.eyebrowText}>
                {isAdmin
                  ? 'STUDIO QUẢN TRỊ • TIỆM CUỘN LEN'
                  : 'NHẬN ĐẶT ĐAN MÓC THEO YÊU CẦU'}
              </Text>
            </View>

            <Text style={[styles.bespokeTitle, isMobile && styles.bespokeTitleMobile]}>
              {isAdmin
                ? 'Quản lý cửa tiệm & Tư vấn đơn đặt riêng của khách'
                : 'Bạn muốn một mẫu len mang dấu ấn riêng?'}
            </Text>

            <Text style={styles.bespokeDesc}>
              {isAdmin
                ? 'Theo dõi hộp thư khách hàng đang ping sản phẩm, phản hồi tư vấn phối màu theo yêu cầu và cập nhật kho mẫu len thủ công nhanh chóng.'
                : 'Tiệm nhận phối màu theo sở thích, điều chỉnh kích thước hoặc đan móc theo hình mẫu bạn gửi. Mỗi đơn hàng đều được gói hộp quà kèm thiệp viết tay miễn phí.'}
            </Text>

            {/* Clean inline icon + text highlights (warm latte circles, no pill boxes) */}
            <View style={styles.highlightsRow}>
              {isAdmin ? (
                <>
                  <View style={styles.highlightInlineItem}>
                    <View style={styles.highlightIconLatte}>
                      <Package size={13} color="#6B442A" />
                    </View>
                    <Text style={styles.highlightInlineText}>
                      {uniqueProductCount} mẫu trên kệ
                    </Text>
                  </View>
                  <View style={styles.highlightInlineItem}>
                    <View style={styles.highlightIconLatte}>
                      <MessageCircle size={13} color="#6B442A" />
                    </View>
                    <Text style={styles.highlightInlineText}>
                      {conversations.length} hội thoại
                      {unreadCount > 0 ? ` (${unreadCount} mới)` : ''}
                    </Text>
                  </View>
                  <View style={styles.highlightInlineItem}>
                    <View style={styles.highlightIconLatte}>
                      <ShoppingBag size={13} color="#6B442A" />
                    </View>
                    <Text style={styles.highlightInlineText}>
                      {pendingOrdersCount} đơn chờ duyệt
                    </Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.highlightInlineItem}>
                    <View style={styles.highlightIconLatte}>
                      <Palette size={13} color="#6B442A" />
                    </View>
                    <Text style={styles.highlightInlineText}>
                      Tuỳ chọn màu sắc & kiểu dáng
                    </Text>
                  </View>
                  <View style={styles.highlightInlineItem}>
                    <View style={styles.highlightIconLatte}>
                      <Gift size={13} color="#6B442A" />
                    </View>
                    <Text style={styles.highlightInlineText}>
                      Tặng kèm hộp quà & thiệp
                    </Text>
                  </View>
                  <View style={styles.highlightInlineItem}>
                    <View style={styles.highlightIconLatte}>
                      <Clock size={13} color="#6B442A" />
                    </View>
                    <Text style={styles.highlightInlineText}>
                      Hoàn thiện tỉ mỉ 5–6 ngày
                    </Text>
                  </View>
                </>
              )}
            </View>
          </View>

          {/* CTA Buttons — Warm Coffee-Brown Primary CTA (#6B442A, hover #573520) */}
          <View style={[styles.bespokeActions, isMobile && styles.bespokeActionsMobile]}>
            <Pressable
              style={({ hovered, pressed }: any) => [
                styles.primaryCtaBtn,
                hovered && styles.primaryCtaBtnHover,
                pressed && { opacity: 0.9 },
              ]}
              onPress={openChat}>
              <MessageCircle size={16} color="#FFFDF9" />
              <Text style={styles.primaryCtaText}>
                {isAdmin
                  ? unreadCount > 0
                    ? `Hộp thư khách (${unreadCount})`
                    : 'Mở hộp thư khách hàng'
                  : 'Nhắn Tiệm đặt mẫu riêng'}
              </Text>
            </Pressable>

            {isAdmin ? (
              <TouchableOpacity
                style={styles.secondaryCtaBtn}
                onPress={() => router.push('/add-product')}
                activeOpacity={0.8}>
                <PlusCircle size={15} color="#2C1E16" />
                <Text style={styles.secondaryCtaText}>Đăng mẫu len mới</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.secondaryCtaBtn}
                onPress={() => handleCategoryPress('All')}
                activeOpacity={0.8}>
                <Text style={styles.secondaryCtaText}>Khám phá kệ len sẵn có ↑</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>

      {/* 2. Seamless Shop Reviews Section (Directly on page background, airy py-12, minimal empty state) */}
      <View style={styles.reviewsBand}>
        <View
          style={[
            styles.innerRail,
            styles.reviewsInner,
            isMobile && styles.innerRailMobile,
            isMobile && styles.reviewsInnerMobile,
          ]}>
          <View style={[styles.shopReviewHeader, isMobile && styles.shopReviewHeaderMobile]}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <View style={styles.reviewTitleRow}>
                <Text style={[styles.shopReviewTitle, isMobile && styles.shopReviewTitleMobile]}>
                  Đánh giá Shop — Tiệm Cuộn Len
                </Text>
                {shopReviews.length > 0 && (
                  <View style={styles.shopRatingInline}>
                    <Star size={13} color="#D97706" fill="#D97706" />
                    <Text style={styles.shopRatingInlineText}>
                      {avgShopRating}/5 ({shopReviews.length} đánh giá)
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.shopReviewSub}>
                {shopReviews.length === 0
                  ? 'Chưa có đánh giá nào từ khách hàng — hãy chia sẻ cảm nhận thực tế sau khi nhận đơn hàng cùng Tiệm nhé.'
                  : 'Cảm nhận thực tế từ khách hàng sau khi nhận đơn hàng hoàn thành tại Tiệm.'}
              </Text>
            </View>

            {!showShopReviewForm && (
              <TouchableOpacity
                style={styles.writeShopReviewBtn}
                onPress={() => setShowShopReviewForm(true)}
                activeOpacity={0.82}>
                <MessageSquare size={14} color="#2C1E16" />
                <Text style={styles.writeShopReviewBtnText}>Viết đánh giá Shop</Text>
              </TouchableOpacity>
            )}
          </View>

          {reviewStatusMsg ? (
            <View style={styles.reviewStatusBanner}>
              <Text style={styles.reviewStatusBannerText}>{reviewStatusMsg}</Text>
            </View>
          ) : null}

          {showShopReviewForm && (
            <View style={styles.shopReviewFormBox}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#2C1E16' }}>
                  Chọn số sao đánh giá Tiệm:
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <TouchableOpacity key={star} onPress={() => setShopRating(star)}>
                      <Star
                        size={22}
                        color="#D97706"
                        fill={star <= shopRating ? '#D97706' : 'transparent'}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <TextInput
                style={styles.shopReviewerNameInput}
                value={reviewerName}
                onChangeText={setReviewerName}
                placeholder="Tên của bạn (VD: Minh Anh)"
                placeholderTextColor={COLORS.lightText}
              />

              <TextInput
                style={styles.shopReviewInput}
                value={shopComment}
                onChangeText={setShopComment}
                placeholder="Chia sẻ trải nghiệm tư vấn, đóng gói hộp quà, giao hàng của Tiệm..."
                placeholderTextColor={COLORS.lightText}
                multiline
              />

              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'flex-end',
                  gap: 8,
                  flexWrap: 'wrap',
                }}>
                <TouchableOpacity
                  style={styles.shopCancelBtn}
                  onPress={() => {
                    setShowShopReviewForm(false);
                    setShopComment('');
                  }}>
                  <Text style={styles.shopCancelBtnText}>Huỷ</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.shopSubmitBtn}
                  onPress={handleSubmitShopReview}>
                  <Text style={styles.shopSubmitBtnText}>Gửi đánh giá Shop</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {shopReviews.length > 0 && (
            <View style={[styles.shopReviewsGrid, isMobile && styles.shopReviewsGridMobile]}>
              {shopReviews.slice(0, 12).map((rev) => {
                const isReplyingThis = replyingReviewId === rev.id;
                return (
                  <View
                    key={rev.id}
                    style={[
                      styles.shopReviewItem,
                      !isMobile && styles.shopReviewItemDesktop,
                    ]}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 6,
                        gap: 8,
                      }}>
                      <Text style={styles.shopReviewerName} numberOfLines={1}>
                        {rev.userName}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 2 }}>
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            size={12}
                            color="#D97706"
                            fill={s <= rev.rating ? '#D97706' : 'transparent'}
                          />
                        ))}
                      </View>
                    </View>

                    <Text style={styles.shopReviewComment}>{rev.comment}</Text>

                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8,
                        marginTop: 8,
                      }}>
                      <Text style={styles.shopReviewDate}>
                        Khách hàng Tiệm Cuộn Len • {formatReviewDate(rev.date)}
                      </Text>

                      {isAdmin && (
                        <View style={styles.adminReviewActionsRow}>
                          <TouchableOpacity
                            style={styles.adminReplyTriggerBtn}
                            onPress={() => {
                              if (isReplyingThis) {
                                setReplyingReviewId(null);
                                setReplyDraftText('');
                              } else {
                                setReplyingReviewId(rev.id);
                                setReplyDraftText(rev.adminReply || '');
                              }
                            }}
                            activeOpacity={0.8}>
                            <Edit3 size={11} color="#2C1E16" />
                            <Text style={styles.adminReplyTriggerText}>
                              {rev.adminReply ? 'Sửa phản hồi' : 'Trả lời'}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.adminDeleteReviewBtn}
                            onPress={() => handleDeleteShopReview(rev.id)}
                            activeOpacity={0.8}>
                            <Trash2 size={11} color="#B91C1C" />
                            <Text style={styles.adminDeleteReviewText}>Xoá</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>

                    {rev.adminReply ? (
                      <View style={styles.adminReplyDisplayBox}>
                        <View style={styles.adminReplyHeaderRow}>
                          <CornerDownRight size={12} color="#7C3A30" />
                          <Text style={styles.adminReplyBadgeText}>
                            Phản hồi từ Tiệm Cuộn Len
                          </Text>
                          {rev.adminReplyDate ? (
                            <Text style={styles.adminReplyDateText}>
                              • {formatReviewDate(rev.adminReplyDate)}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={styles.adminReplyBodyText}>{rev.adminReply}</Text>
                      </View>
                    ) : null}

                    {isAdmin && isReplyingThis && (
                      <View style={styles.adminReplyEditorBox}>
                        <TextInput
                          style={styles.adminReplyInput}
                          value={replyDraftText}
                          onChangeText={setReplyDraftText}
                          placeholder={`Nhập lời cảm ơn hoặc phản hồi gửi tới ${rev.userName}...`}
                          placeholderTextColor={COLORS.lightText}
                          multiline
                        />
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'flex-end',
                            gap: 6,
                            flexWrap: 'wrap',
                          }}>
                          {rev.adminReply ? (
                            <TouchableOpacity
                              style={styles.adminDeleteReviewBtn}
                              onPress={() => {
                                replyToShopReview(rev.id, '');
                                setReplyingReviewId(null);
                                setReplyDraftText('');
                              }}
                              activeOpacity={0.8}>
                              <Text style={styles.adminDeleteReviewText}>
                                Xoá phản hồi
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                          <TouchableOpacity
                            style={styles.shopCancelBtn}
                            onPress={() => {
                              setReplyingReviewId(null);
                              setReplyDraftText('');
                            }}
                            activeOpacity={0.8}>
                            <Text style={styles.shopCancelBtnText}>Huỷ</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.shopSubmitBtn}
                            onPress={() => handleSaveAdminReply(rev.id)}
                            activeOpacity={0.8}>
                            <Text style={styles.shopSubmitBtnText}>Gửi phản hồi</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>

      {/* 3. Full-Width Clean Editorial Boutique Footer */}
      <View style={styles.footerFullBand}>
        <View
          style={[
            styles.innerRail,
            styles.footerInner,
            isMobile && styles.innerRailMobile,
            isMobile && {
              paddingTop: 32,
              paddingBottom: BOTTOM_NAV_SPACER,
            },
          ]}>
          <View style={[styles.columnsRow, isMobile && styles.columnsRowMobile]}>
            {/* Column 1: Brand Story + Refined Return Guarantee Note */}
            <View style={[styles.brandCol, !isMobile && styles.brandColDesktop]}>
              <View style={styles.brandHeaderRow}>
                <View style={styles.brandLogoWrap}>
                  <Image
                    source={require('../../assets/images/logo-shop.png')}
                    style={styles.brandLogoImg}
                    resizeMode="cover"
                  />
                </View>
                <View>
                  <Text style={styles.brandName}>Tiệm Cuộn Len</Text>
                  <Text style={styles.brandTagline}>LEN THỦ CÔNG VIỆT NAM</Text>
                </View>
              </View>

              <Text style={styles.brandBio}>
                Chuyên sản phẩm Len thủ công & Kẽm nhung: móc khoá, thú bông, hoa
                trang trí, túi xách và phụ kiện handmade chăm chút từng chi tiết.
              </Text>

              <View style={styles.statusRow}>
                <View style={styles.statusDot} />
                <Text style={styles.statusText}>
                  Mở cửa mỗi ngày (08:00 – 22:00) • Giao hàng toàn quốc
                </Text>
              </View>

              {/* Warm Beige-Brown Buyer Protection Note */}
              <View style={styles.returnGuaranteeNote}>
                <View style={styles.returnGuaranteeHeader}>
                  <ShieldCheck size={14} color="#6B442A" strokeWidth={2.2} />
                  <Text style={styles.returnGuaranteeTitle}>
                    Cam kết đổi trả & đồng kiểm 100%
                  </Text>
                </View>
                <Text style={styles.returnGuaranteeDesc}>
                  Đổi trả miễn phí 1-đổi-1 hoặc hoàn tiền 100% nếu sản phẩm lỗi đan móc, sai mẫu hay hỏng form do vận chuyển — an tâm khi thanh toán QR hoặc nhận COD.
                </Text>
              </View>
            </View>

            {/* Column 2: Clean Emoji-Free Category Links */}
            <View style={[styles.linksCol, !isMobile && styles.linksColDesktop]}>
              <Text style={styles.colTitle}>BỘ SƯU TẬP</Text>
              <TouchableOpacity
                style={styles.footerLinkBtn}
                onPress={() => handleCategoryPress('All')}>
                <Text style={styles.footerLinkText}>
                  Tất cả sản phẩm ({uniqueProductCount} mẫu)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.footerLinkBtn}
                onPress={() => handleCategoryPress('VelvetWire')}>
                <Text style={styles.footerLinkText}>Sản phẩm Kẽm nhung</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.footerLinkBtn}
                onPress={() => handleCategoryPress('Keychains')}>
                <Text style={styles.footerLinkText}>Móc khoá đáng yêu</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.footerLinkBtn}
                onPress={() => handleCategoryPress('Yarn')}>
                <Text style={styles.footerLinkText}>Len cuộn & Nguyên liệu</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.footerLinkBtn}
                onPress={() => handleCategoryPress('Crochet')}>
                <Text style={styles.footerLinkText}>Hoa len & Quà tặng</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.footerLinkBtn}
                onPress={() => handleCategoryPress('Bags')}>
                <Text style={styles.footerLinkText}>Túi xách & Ví len</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.footerLinkBtn}
                onPress={() => handleCategoryPress('Dolls')}>
                <Text style={styles.footerLinkText}>Thú bông & Búp bê len</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.footerLinkBtn}
                onPress={() => handleCategoryPress('Accessories')}>
                <Text style={styles.footerLinkText}>Phụ kiện & Decor len</Text>
              </TouchableOpacity>
            </View>

            {/* Column 3: Clean Emoji-Free Role-Specific Quick Links */}
            <View style={[styles.linksCol, !isMobile && styles.linksColDesktop]}>
              <Text style={styles.colTitle}>
                {isAdmin ? 'QUẢN TRỊ TIỆM' : 'DÀNH CHO BẠN'}
              </Text>
              {isAdmin ? (
                <>
                  <TouchableOpacity
                    style={styles.footerLinkBtn}
                    onPress={() => router.push('/manage-products')}>
                    <Text style={styles.footerLinkText}>Quản lý kho sản phẩm</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.footerLinkBtn}
                    onPress={() => router.push('/orders')}>
                    <Text style={styles.footerLinkText}>Duyệt & quản lý đơn hàng</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.footerLinkBtn}
                    onPress={() => router.push('/payment-methods')}>
                    <Text style={styles.footerLinkText}>Cấu hình tài khoản QR</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.footerLinkBtn}
                    onPress={openChat}>
                    <Text style={styles.footerLinkText}>Hộp thư tư vấn khách hàng</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.footerLinkBtn}
                    onPress={() => router.push('/cart')}>
                    <Text style={styles.footerLinkText}>Giỏ hàng của bạn</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.footerLinkBtn}
                    onPress={() => router.push('/favorites')}>
                    <Text style={styles.footerLinkText}>Sản phẩm đã yêu thích</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.footerLinkBtn}
                    onPress={() => router.push('/orders')}>
                    <Text style={styles.footerLinkText}>Theo dõi đơn đặt hàng</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.footerLinkBtn}
                    onPress={openChat}>
                    <Text style={styles.footerLinkText}>Chat tư vấn & Ping sản phẩm</Text>
                  </TouchableOpacity>
                </>
              )}
              <TouchableOpacity
                style={styles.footerLinkBtn}
                onPress={() => setShowShareModal(true)}>
                <Text style={styles.footerLinkText}>Chia sẻ link Web qua Zalo / FB</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Single-Row Bottom Copyright Bar (border-t border-stone-300/50 pt-6 mt-10) */}
          <View style={[styles.bottomBar, isMobile && styles.bottomBarMobile]}>
            <Text style={styles.copyrightText} numberOfLines={isMobile ? 2 : 1}>
              © 2026 Tiệm Cuộn Len Handmade (tiemcuonlen.shop) • Đan móc thủ công bằng cả trái tim
            </Text>

            <View style={styles.bottomActionsRow}>
              <TouchableOpacity
                style={styles.policyLink}
                onPress={() => setShowShareModal(true)}>
                <Share2 size={13} color="#6B5344" />
                <Text style={styles.policyLinkText}>Chia sẻ Web</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.policyLink}
                onPress={() => router.push('/privacy')}>
                <ShieldCheck size={13} color="#6B5344" />
                <Text style={styles.policyLinkText}>Bảo mật</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.policyLink}
                onPress={() => router.push('/help')}>
                <HelpCircle size={13} color="#6B5344" />
                <Text style={styles.policyLinkText}>Trợ giúp</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.backToTopBtn}
                onPress={handleBackToTop}
                activeOpacity={0.75}>
                <ArrowUp size={13} color="#2C1E16" />
                <Text style={styles.backToTopText}>Đầu trang</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>

      {showShareModal ? (
        <ShareModal
          visible={showShareModal}
          onClose={() => setShowShareModal(false)}
          type="website"
          title="Tiệm Cuộn Len Handmade (tiemcuonlen.shop)"
          subtitle="🧶 Chuyên sản phẩm Len thủ công & Kẽm nhung đặt làm theo mẫu"
          priceText="Freeship 0₫ mọi đơn toàn quốc"
          url={PUBLIC_SHOP_URL}
          shareText={`🧶 Tiệm Cuộn Len Handmade — Chuyên đan móc len thủ công & hoa kẽm nhung theo yêu cầu (móc khoá, thú bông, bó hoa, túi xách, phụ kiện).\n🎁 Có tuỳ chọn Set Quà Tặng Đặc Biệt xinh xắn, miễn phí vận chuyển (Freeship 0₫) cho mọi đơn hàng toàn quốc!`}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  rootFullWidth: {
    width: '100%',
    marginTop: 28,
    position: 'relative',
    overflow: 'hidden',
  },
  bottomCirclesLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: 'none',
  },
  // Decorative Beige Big Circles (no pink/lavender)
  bottomCircleFilled: {
    position: 'absolute',
    top: -40,
    left: -110,
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: '#DECBB5',
    opacity: 0.34,
    ...Platform.select<ViewStyle>({
      web: { filter: 'blur(2px)' } as any,
      default: {},
    }),
  },
  bottomCircleRing: {
    position: 'absolute',
    top: 40,
    right: -70,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: 'rgba(201, 179, 151, 0.46)',
  },
  innerRail: {
    width: '100%',
    maxWidth: MAX_CONTAINER_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: 24,
  },
  innerRailMobile: {
    paddingHorizontal: 12,
  },

  /* 1. Seamless Transparent Bespoke Section — flows naturally over watercolor canvas, zero hard borders */
  bespokeBand: {
    width: '100%',
    backgroundColor: 'transparent',
  },
  bespokeInner: {
    paddingVertical: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 36,
  },
  bespokeInnerMobile: {
    paddingVertical: 28,
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 20,
  },
  bespokeContentLeft: {
    gap: 10,
  },
  bespokeContentLeftDesktop: {
    flex: 1,
    maxWidth: 660,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrowText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#6B442A',
    letterSpacing: 1.1,
  },
  bespokeTitle: {
    fontFamily: EDITORIAL_SERIF_FONT,
    fontSize: 28,
    fontWeight: '700',
    color: '#2C1E16',
    lineHeight: 36,
    letterSpacing: -0.3,
  },
  bespokeTitleMobile: {
    fontSize: 22,
    lineHeight: 29,
  },
  bespokeDesc: {
    fontSize: 14,
    color: '#5C4537',
    lineHeight: 22,
  },
  // 3 inline icon + text highlights (no white pill background)
  highlightsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 18,
    marginTop: 6,
  },
  highlightInlineItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  highlightIconLatte: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#EDE1D1',
    borderWidth: 1,
    borderColor: 'rgba(201, 179, 151, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlightInlineText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#3D2B1F',
  },
  bespokeActions: {
    gap: 10,
    minWidth: 230,
  },
  bespokeActionsMobile: {
    width: '100%',
    minWidth: 0,
  },
  // Warm coffee-brown primary CTA (#6B442A, hover #573520)
  primaryCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#6B442A',
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 999,
    shadowColor: '#3D2415',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 2,
    ...Platform.select<ViewStyle>({
      web: {
        transitionProperty: 'background-color, box-shadow',
        transitionDuration: '180ms',
        cursor: 'pointer',
      } as any,
      default: {},
    }),
  },
  primaryCtaBtnHover: {
    backgroundColor: '#573520',
  },
  primaryCtaText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFDF9',
  },
  secondaryCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.85)',
    ...Platform.select<ViewStyle>({
      web: { backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' } as any,
      default: {},
    }),
  },
  secondaryCtaText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2C1E16',
  },

  /* 2. Seamless Shop Reviews Band (Borderless directly on page canvas, airy py-12) */
  reviewsBand: {
    width: '100%',
    backgroundColor: 'transparent',
  },
  reviewsInner: {
    paddingVertical: 48,
    gap: 20,
  },
  reviewsInnerMobile: {
    paddingVertical: 28,
    gap: 14,
  },
  shopReviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 20,
  },
  shopReviewHeaderMobile: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 12,
  },
  reviewTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  shopReviewTitle: {
    fontFamily: EDITORIAL_SERIF_FONT,
    fontSize: 22,
    fontWeight: '700',
    color: '#2C1E16',
    letterSpacing: -0.3,
  },
  shopReviewTitleMobile: {
    fontSize: 19,
  },
  shopRatingInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  shopRatingInlineText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#7C3A30',
  },
  shopReviewSub: {
    fontSize: 13.5,
    color: '#6B5344',
    lineHeight: 20,
  },
  writeShopReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.85)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    flexShrink: 0,
    shadowColor: '#3D2B1F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1,
    ...Platform.select<ViewStyle>({
      web: { backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' } as any,
      default: {},
    }),
  },
  writeShopReviewBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2C1E16',
  },
  reviewStatusBanner: {
    backgroundColor: '#E3EFE6',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  reviewStatusBannerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#3E6B52',
  },
  shopReviewFormBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.88)',
    gap: 12,
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
    ...Platform.select<ViewStyle>({
      web: { backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } as any,
      default: {},
    }),
  },
  shopReviewerNameInput: {
    backgroundColor: '#FAF7F2',
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.12)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    color: '#2C1E16',
  },
  shopReviewInput: {
    backgroundColor: '#FAF7F2',
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.12)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#2C1E16',
    minHeight: 74,
    textAlignVertical: 'top',
  },
  shopCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.16)',
  },
  shopCancelBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#5C4537',
  },
  shopSubmitBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#6B442A',
  },
  shopSubmitBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  shopReviewsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  shopReviewsGridMobile: {
    flexDirection: 'column',
  },
  shopReviewItem: {
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
    ...Platform.select<ViewStyle>({
      web: { backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } as any,
      default: {},
    }),
  },
  shopReviewItemDesktop: {
    width: Platform.OS === 'web' ? ('calc((100% - 28px) / 3)' as any) : '31.5%',
  },
  shopReviewerName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#2C1E16',
    flex: 1,
  },
  shopReviewComment: {
    fontSize: 13,
    color: '#57534E',
    lineHeight: 19,
  },
  shopReviewDate: {
    fontSize: 11.5,
    color: '#8C7563',
    fontWeight: '500',
  },
  adminReviewActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  adminReplyTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3ECE2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  adminReplyTriggerText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2C1E16',
  },
  adminDeleteReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  adminDeleteReviewText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B91C1C',
  },
  adminReplyDisplayBox: {
    marginTop: 10,
    backgroundColor: '#FAF7F2',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderLeftWidth: 2.5,
    borderLeftColor: '#7C3A30',
    gap: 3,
  },
  adminReplyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  adminReplyBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#7C3A30',
  },
  adminReplyDateText: {
    fontSize: 10.5,
    color: '#8C7563',
  },
  adminReplyBodyText: {
    fontSize: 12.5,
    color: '#3D2B1F',
    lineHeight: 18,
  },
  adminReplyEditorBox: {
    marginTop: 10,
    gap: 8,
  },
  adminReplyInput: {
    backgroundColor: '#FAF7F2',
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.14)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12.5,
    color: '#2C1E16',
    minHeight: 58,
    textAlignVertical: 'top',
  },

  /* 3. Full-Width Warm Sand-Latte Footer (#EDE1D1) grounding the Beige gradient */
  footerFullBand: {
    width: '100%',
    backgroundColor: '#EDE1D1',
    borderTopWidth: 1,
    borderTopColor: 'rgba(201, 179, 151, 0.45)',
    ...Platform.select<ViewStyle>({
      web: {
        backgroundImage:
          'linear-gradient(180deg, rgba(244, 236, 225, 0.65) 0%, #EDE1D1 100%)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
      } as any,
      default: {},
    }),
  },
  footerInner: {
    paddingTop: 56,
    paddingBottom: BOTTOM_NAV_SPACER,
  },
  columnsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 44,
  },
  columnsRowMobile: {
    flexDirection: 'column',
    gap: 28,
  },
  brandCol: {
    gap: 12,
  },
  brandColDesktop: {
    flex: 1.5,
    maxWidth: 440,
  },
  brandHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandLogoWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.1)',
  },
  brandLogoImg: {
    width: '100%',
    height: '100%',
  },
  brandName: {
    fontFamily: EDITORIAL_SERIF_FONT,
    fontSize: 20,
    fontWeight: '700',
    color: '#2C1E16',
    letterSpacing: -0.2,
  },
  brandTagline: {
    fontSize: 10,
    fontWeight: '700',
    color: '#7C4D34',
    letterSpacing: 1.1,
    marginTop: 1,
  },
  brandBio: {
    fontSize: 13.5,
    color: '#5C4537',
    lineHeight: 21,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#2E7D32',
  },
  statusText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#57534E',
  },
  // Warm neutral beige-brown buyer protection note harmonizing with Beige & Latte
  returnGuaranteeNote: {
    marginTop: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 4,
  },
  returnGuaranteeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  returnGuaranteeTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B442A',
    letterSpacing: 0.1,
  },
  returnGuaranteeDesc: {
    fontSize: 12,
    color: '#44403C',
    lineHeight: 18,
  },
  linksCol: {
    gap: 9,
  },
  linksColDesktop: {
    flex: 1,
  },
  colTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#78716C',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  footerLinkBtn: {
    paddingVertical: 2,
  },
  footerLinkText: {
    fontSize: 13.5,
    fontWeight: '500',
    color: '#3D2B1F',
    lineHeight: 20,
  },
  // Single-row bottom copyright bar (border-t border-stone-300/50 pt-6 mt-10)
  bottomBar: {
    marginTop: 40,
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: 'rgba(168, 162, 158, 0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  bottomBarMobile: {
    marginTop: 28,
    paddingTop: 18,
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 12,
  },
  copyrightText: {
    fontSize: 12.5,
    color: '#6B5344',
    flexShrink: 1,
  },
  bottomActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
  },
  policyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  policyLinkText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#5C4537',
  },
  backToTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.18)',
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
  },
  backToTopText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2C1E16',
  },
});
