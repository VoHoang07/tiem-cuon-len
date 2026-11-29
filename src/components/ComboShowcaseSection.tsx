import {
    CURATED_COMBO_DEFINITIONS,
    CuratedComboDefinition,
} from '@/data/comboCatalog';
import { Product } from '@/types/product';
import { resolveImageUri } from '@/utils/comboStudioComposer';
import { formatVND } from '@/utils/formatCurrency';
import { useRouter } from 'expo-router';
import { ArrowRight, ChevronRight, Plus } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import {
    Image,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
    type ViewStyle,
} from 'react-native';

const EDITORIAL_SERIF_FONT = Platform.select({
  web: "'Playfair Display', 'Lora', Georgia, 'Times New Roman', serif",
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
});

/** Removes leading pictographic emojis/symbols so boutique labels stay clean and uniform. */
function stripLeadingEmoji(raw: string): string {
  return String(raw || '')
    .replace(/^[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D\s]+/gu, '')
    .trim();
}

/** Removes redundant quotation marks from combo display titles without altering underlying data. */
function cleanComboTitle(raw: string): string {
  return String(raw || '')
    .replace(/["""'']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Formats a concise 1-line "Gồm: ..." summary from the primary combo package name. */
function buildCompactSetSummary(def: CuratedComboDefinition): string {
  const rawPkg = stripLeadingEmoji(def.packages[0]?.name || def.shortTitle);
  const cleaned = rawPkg
    .replace(/^(?:Set Mini|Set Lớn|Gói Tinh Tế|Gói Cao Cấp)\s*:\s*/i, '')
    .replace(/\s*\(Freeship\s*0₫\)\s*$/i, '')
    .trim();
  return `Gồm: ${cleaned || def.shortTitle}`;
}

interface ComboShowcaseSectionProps {
  products: Product[];
}

export function ComboShowcaseSection({ products }: ComboShowcaseSectionProps) {
  const router = useRouter();
  const { width: rawWidth } = useWindowDimensions();
  const windowWidth =
    rawWidth > 0
      ? rawWidth
      : typeof window !== 'undefined' && window.innerWidth > 0
      ? window.innerWidth
      : 1024;
  const isMobile = windowWidth < 640;
  const isDesktop = windowWidth >= 900;

  const [selectedThemeId, setSelectedThemeId] = useState<string>('all');
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [canScrollChipsRight, setCanScrollChipsRight] = useState(true);
  const chipsScrollRef = useRef<ScrollView | null>(null);
  const chipsScrollXRef = useRef(0);

  const byProductId = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) {
      if (p && p.id) map.set(p.id, p);
    }
    return map;
  }, [products]);

  const visibleDefs = useMemo(() => {
    if (selectedThemeId === 'all') return CURATED_COMBO_DEFINITIONS;
    return CURATED_COMBO_DEFINITIONS.filter((d) => d.id === selectedThemeId);
  }, [selectedThemeId]);

  const handleChipsScroll = (e: any) => {
    const x = e?.nativeEvent?.contentOffset?.x ?? 0;
    const contentW = e?.nativeEvent?.contentSize?.width ?? 0;
    const layoutW = e?.nativeEvent?.layoutMeasurement?.width ?? 0;
    chipsScrollXRef.current = x;
    if (contentW > 0 && layoutW > 0) {
      setCanScrollChipsRight(x + layoutW < contentW - 8);
    }
  };

  const handleScrollChipsNext = () => {
    chipsScrollRef.current?.scrollTo({
      x: chipsScrollXRef.current + 180,
      animated: true,
    });
  };

  const renderDualPhotoBox = (def: CuratedComboDefinition) => {
    const p1 = byProductId.get(def.primaryProductId);
    const p2 = byProductId.get(def.secondaryProductId);
    const img1 = p1?.image || p1?.colorOptions?.[0]?.image || null;
    const img2 =
      p2?.image ||
      p2?.colorOptions?.[1]?.image ||
      p2?.colorOptions?.[0]?.image ||
      img1;
    const savings = Math.max(0, def.originalPrice - def.price);

    return (
      <View style={styles.dualPhotoOuter}>
        <View
          style={[
            styles.dualPhotoFrame,
            isMobile && styles.dualPhotoFrameMobile,
          ]}>
          <View style={styles.dualPhotoSplitRow}>
            <View style={styles.dualHalfBox}>
              {img1 ? (
                Platform.OS === 'web' && resolveImageUri(img1) ? (
                  React.createElement('img', {
                    src: resolveImageUri(img1)!,
                    alt: p1?.name || def.shortTitle,
                    loading: 'lazy',
                    decoding: 'async',
                    style: {
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                    },
                  })
                ) : (
                  <Image
                    source={typeof img1 === 'string' ? { uri: img1 } : (img1 as any)}
                    style={styles.dualHalfImg}
                    resizeMode="cover"
                  />
                )
              ) : (
                <View style={styles.dualPlaceholder} />
              )}
            </View>

            <View style={styles.dualHalfBox}>
              {img2 ? (
                Platform.OS === 'web' && resolveImageUri(img2) ? (
                  React.createElement('img', {
                    src: resolveImageUri(img2)!,
                    alt: p2?.name || def.shortTitle,
                    loading: 'lazy',
                    decoding: 'async',
                    style: {
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                    },
                  })
                ) : (
                  <Image
                    source={typeof img2 === 'string' ? { uri: img2 } : (img2 as any)}
                    style={styles.dualHalfImg}
                    resizeMode="cover"
                  />
                )
              ) : (
                <View style={styles.dualPlaceholder} />
              )}
            </View>
          </View>

          {/* Minimal Center Plus Indicator (w-6 h-6) */}
          <View style={styles.centerPlusCircle}>
            <Plus size={12} color="#57534E" strokeWidth={2.4} />
          </View>

          {/* Single Clean Discount Badge (Top-Right Only) */}
          {savings > 0 && (
            <View style={styles.savingsBadgeTopRight}>
              <Text style={styles.savingsBadgeText}>
                -{Math.round(savings / 1000)}k
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderComboCard = (def: CuratedComboDefinition) => {
    const isHovered = hoveredCardId === def.id;
    const eyebrowText = stripLeadingEmoji(def.themeBadge);
    const titleText = cleanComboTitle(def.name);
    const summaryText = buildCompactSetSummary(def);

    return (
      <Pressable
        key={def.id}
        onPress={() => router.push(`/product/${def.id}`)}
        onHoverIn={Platform.OS === 'web' ? () => setHoveredCardId(def.id) : undefined}
        onHoverOut={
          Platform.OS === 'web'
            ? () => setHoveredCardId((prev) => (prev === def.id ? null : prev))
            : undefined
        }
        style={({ pressed }) => [
          styles.comboCard,
          isMobile && styles.comboCardMobile,
          isDesktop && styles.comboCardDesktop,
          !isDesktop && !isMobile && styles.comboCardTablet,
          isHovered && styles.comboCardHovered,
          pressed && { opacity: 0.94 },
        ]}>
        {renderDualPhotoBox(def)}

        {/* 3-Tier Clean Boutique Body + Pinned Equal-Height Footer */}
        <View style={styles.cardBody}>
          <View style={styles.cardInfoStack}>
            {/* Tier 1: Eyebrow Theme Label (moss green for Freeship, terracotta accent for others) */}
            <Text
              style={[
                styles.eyebrowText,
                def.freeshipBadge && styles.eyebrowTextSage,
              ]}
              numberOfLines={1}>
              {eyebrowText}
            </Text>

            {/* Tier 2: Crisp 2-Line Combo Title */}
            <Text style={styles.comboTitle} numberOfLines={2}>
              {titleText}
            </Text>

            {/* Tier 3: Concise 1-Line Set Summary (replaces long description + gray box) */}
            <Text style={styles.setSummaryText} numberOfLines={1}>
              {summaryText}
            </Text>
          </View>

          {/* Pinned Bottom Footer: Single-Line Price + Refined Outline CTA */}
          <View style={styles.cardFooterRow}>
            <View style={styles.priceLine}>
              <Text style={styles.comboPriceText}>{formatVND(def.price)}</Text>
              <Text style={styles.originalPriceText}>
                {formatVND(def.originalPrice)}
              </Text>
            </View>

            <View
              style={[
                styles.pickComboBtn,
                isHovered && styles.pickComboBtnHovered,
              ]}>
              <Text
                style={[
                  styles.pickComboBtnText,
                  isHovered && styles.pickComboBtnTextHovered,
                ]}>
                Phối mẫu
              </Text>
              <ArrowRight
                size={12}
                color={isHovered ? '#FFFFFF' : '#5C3B24'}
                strokeWidth={2}
              />
            </View>
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.sectionWrap, isMobile && styles.sectionWrapMobile]}>
      {/* Editorial Section Header */}
      <View style={[styles.headerBox, isMobile && styles.headerBoxMobile]}>
        <View style={styles.headerTitleCol}>
          <Text style={styles.sectionEyebrow}>GỢI Ý PHỐI SẴN • TIẾT KIỆM HƠN</Text>
          <Text
            style={[styles.sectionTitle, isMobile && styles.sectionTitleMobile]}>
            Combo Tiết Kiệm Được Yêu Thích Nhất
          </Text>
          <Text style={styles.sectionSub}>
            Chọn bộ Combo yêu thích để tự phối 2 mẫu và xem ảnh ghép trực tiếp.
          </Text>
        </View>

        {/* Minimal Uniform Theme Filter Bar (emoji-free + right fade & scroll chevron) */}
        <View style={styles.filterBarWrap}>
          <ScrollView
            ref={chipsScrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            onScroll={handleChipsScroll}
            scrollEventThrottle={16}
            onContentSizeChange={(contentW) => {
              if (contentW <= windowWidth - 64) {
                setCanScrollChipsRight(false);
              } else {
                setCanScrollChipsRight(true);
              }
            }}
            style={
              Platform.OS === 'web'
                ? ({ cursor: 'grab', userSelect: 'none' } as any)
                : undefined
            }
            contentContainerStyle={styles.themeChipsRow}>
            <TouchableOpacity
              style={[
                styles.themeFilterChip,
                selectedThemeId === 'all' && styles.themeFilterChipActive,
              ]}
              onPress={() => setSelectedThemeId('all')}
              activeOpacity={0.8}>
              <Text
                style={[
                  styles.themeFilterChipText,
                  selectedThemeId === 'all' && styles.themeFilterChipTextActive,
                ]}>
                Tất cả ({CURATED_COMBO_DEFINITIONS.length})
              </Text>
            </TouchableOpacity>
            {CURATED_COMBO_DEFINITIONS.map((d) => {
              const active = selectedThemeId === d.id;
              return (
                <TouchableOpacity
                  key={d.id}
                  style={[
                    styles.themeFilterChip,
                    active && styles.themeFilterChipActive,
                  ]}
                  onPress={() =>
                    setSelectedThemeId((prev) => (prev === d.id ? 'all' : d.id))
                  }
                  activeOpacity={0.8}>
                  <Text
                    style={[
                      styles.themeFilterChipText,
                      active && styles.themeFilterChipTextActive,
                    ]}>
                    {stripLeadingEmoji(d.shortTitle)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Right Fade + Scroll Next Arrow when horizontal chips overflow */}
          {canScrollChipsRight && (
            <View style={styles.filterRightFadeWrap} pointerEvents="box-none">
              <View style={styles.filterRightFade} pointerEvents="none" />
              <TouchableOpacity
                style={styles.filterNextArrowBtn}
                onPress={handleScrollChipsNext}
                activeOpacity={0.8}
                accessibilityLabel="Xem thêm chủ đề combo">
                <ChevronRight size={15} color="#3D2B1F" strokeWidth={2.2} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>

      {/* Mobile: Horizontal Swipe Strip; Tablet/Desktop: Equal-Height Grid */}
      {isMobile ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.mobileHorizontalRow}>
          {visibleDefs.map((def) => renderComboCard(def))}
        </ScrollView>
      ) : (
        <View
          style={[
            styles.cardsGrid,
            isDesktop && styles.cardsGridDesktop,
            !isDesktop && !isMobile && styles.cardsGridTablet,
          ]}>
          {visibleDefs.map((def) => renderComboCard(def))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionWrap: {
    marginHorizontal: 24,
    marginTop: 22,
    marginBottom: 12,
    backgroundColor: 'transparent',
    paddingVertical: 4,
  },
  sectionWrapMobile: {
    marginHorizontal: 12,
    marginTop: 16,
    marginBottom: 8,
  },
  headerBox: {
    marginBottom: 16,
    gap: 12,
  },
  headerBoxMobile: {
    marginBottom: 12,
    gap: 10,
  },
  headerTitleCol: {
    gap: 4,
  },
  sectionEyebrow: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#7C4D34',
    letterSpacing: 1.1,
  },
  sectionTitle: {
    fontFamily: EDITORIAL_SERIF_FONT,
    fontSize: 22,
    fontWeight: '700',
    color: '#2C1E16',
    letterSpacing: -0.3,
  },
  sectionTitleMobile: {
    fontSize: 18.5,
  },
  sectionSub: {
    fontSize: 13,
    color: '#6B5344',
    lineHeight: 19,
  },
  // Theme Filter Bar + Right Fade / Arrow
  filterBarWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  themeChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
    paddingRight: 40,
  },
  themeFilterChip: {
    paddingHorizontal: 14,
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
  themeFilterChipActive: {
    backgroundColor: '#6B442A',
    borderColor: '#6B442A',
  },
  themeFilterChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#57534E',
  },
  themeFilterChipTextActive: {
    color: '#FFFFFF',
  },
  filterRightFadeWrap: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    width: 56,
  },
  filterRightFade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    ...Platform.select<ViewStyle>({
      web: {
        backgroundImage:
          'linear-gradient(to right, rgba(244, 236, 225, 0), rgba(244, 236, 225, 0.92) 55%, #F4ECE1 100%)',
      } as any,
      default: {
        backgroundColor: 'rgba(244, 236, 225, 0.85)',
      },
    }),
  },
  filterNextArrowBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(44, 30, 22, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  mobileHorizontalRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    paddingRight: 4,
  },
  cardsGrid: {
    flexDirection: 'column',
    gap: 16,
  },
  cardsGridDesktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    justifyContent: 'flex-start',
    gap: 16,
  },
  cardsGridTablet: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    justifyContent: 'flex-start',
    gap: 14,
  },
  // Clean Cream-White Card (bg-white/85 backdrop-blur-sm border border-[#E2D5C3]/70)
  comboCard: {
    flexDirection: 'column',
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.75)',
    overflow: 'hidden',
    shadowColor: '#3D2B1F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
    ...Platform.select<ViewStyle>({
      web: {
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        transitionProperty: 'box-shadow, transform, border-color, background-color',
        transitionDuration: '280ms',
        cursor: 'pointer',
      } as any,
      default: {},
    }),
  },
  comboCardHovered: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderColor: 'rgba(124, 77, 52, 0.35)',
    shadowColor: '#3D2B1F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 4,
    ...Platform.select<ViewStyle>({
      web: {
        transform: [{ translateY: -2 }],
      } as any,
      default: {},
    }),
  },
  comboCardMobile: {
    width: 284,
  },
  comboCardDesktop: {
    width: Platform.OS === 'web' ? ('calc((100% - 32px) / 3)' as any) : '31.5%',
  },
  comboCardTablet: {
    width: Platform.OS === 'web' ? ('calc((100% - 14px) / 2)' as any) : '48.5%',
  },
  // Clean Image Area: rounded-2xl overflow-hidden with thin white gap between the 2 photos
  dualPhotoOuter: {
    padding: 10,
    paddingBottom: 0,
  },
  dualPhotoFrame: {
    width: '100%',
    height: 176,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    position: 'relative',
    overflow: 'hidden',
  },
  dualPhotoFrameMobile: {
    height: 152,
  },
  dualPhotoSplitRow: {
    flexDirection: 'row',
    width: '100%',
    height: '100%',
    gap: 4,
    backgroundColor: '#FFFFFF',
  },
  dualHalfBox: {
    flex: 1,
    height: '100%',
    overflow: 'hidden',
    backgroundColor: '#F5F0EA',
  },
  dualHalfImg: {
    width: '100%',
    height: '100%',
  },
  dualPlaceholder: {
    flex: 1,
    backgroundColor: '#F5F0EA',
  },
  // Minimal w-6 h-6 (24x24) Plus Indicator
  centerPlusCircle: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -12,
    marginTop: -12,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
    ...Platform.select<ViewStyle>({
      web: {
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
      } as any,
      default: {},
    }),
  },
  // Single subtle discount badge top-right
  savingsBadgeTopRight: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    shadowColor: '#2C1E16',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
    ...Platform.select<ViewStyle>({
      web: {
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      } as any,
      default: {},
    }),
  },
  savingsBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#7C4D34',
  },
  // Card Body: 3 Clean Tiers + Pinned Footer
  cardBody: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
    justifyContent: 'space-between',
    gap: 14,
  },
  cardInfoStack: {
    gap: 5,
  },
  eyebrowText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#8A6B54',
    letterSpacing: 0.1,
  },
  eyebrowTextSage: {
    color: '#6B442A',
  },
  comboTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2C1E16',
    lineHeight: 21,
  },
  setSummaryText: {
    fontSize: 13,
    fontWeight: '400',
    color: '#57534E',
    lineHeight: 18,
  },
  // Pinned Equal-Height Footer (mt-auto pt-4 border-t border-stone-100)
  cardFooterRow: {
    marginTop: 'auto',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F5F5F4',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  priceLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 6,
    flexShrink: 1,
  },
  comboPriceText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#6B442A',
  },
  originalPriceText: {
    fontSize: 12,
    color: '#A8A29E',
    textDecorationLine: 'line-through',
  },
  // Refined Outline Pill CTA (hovers smoothly to warm coffee brown #6B442A)
  pickComboBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 6.5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D6C5B1',
    backgroundColor: '#FAF6F0',
    ...Platform.select<ViewStyle>({
      web: {
        transitionProperty: 'background-color, border-color, color',
        transitionDuration: '200ms',
      } as any,
      default: {},
    }),
  },
  pickComboBtnHovered: {
    backgroundColor: '#6B442A',
    borderColor: '#6B442A',
  },
  pickComboBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#5C3B24',
  },
  pickComboBtnTextHovered: {
    color: '#FFFFFF',
  },
});
