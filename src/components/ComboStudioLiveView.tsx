import { SHADOWS } from '@/constants/theme';
import {
    ComboSlotCandidate,
    resolveImageUri,
} from '@/utils/comboStudioComposer';
import { formatVND } from '@/utils/formatCurrency';
import { Check, Plus, Shuffle } from 'lucide-react-native';
import React from 'react';
import {
    Image,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

/**
 * Strips decorative emojis / zodiac symbols so boutique labels look refined and don't truncate on mobile.
 */
export function stripDecorativeEmojis(raw?: string | null): string {
  if (!raw) return '';
  return String(raw)
    .replace(
      /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0E}\u{FE0F}\u{200D}]/gu,
      ''
    )
    .replace(/\s{2,}/g, ' ')
    .trim();
}

interface ComboStudioLiveViewProps {
  slot1: ComboSlotCandidate | null;
  slot2: ComboSlotCandidate | null;
  themeBadge?: string;
  onRandomize?: () => void;
  compact?: boolean;
}

export function ComboStudioLiveView({
  slot1,
  slot2,
  themeBadge,
  onRandomize,
  compact = false,
}: ComboStudioLiveViewProps) {
  const img1 = slot1?.image || slot2?.image || null;
  const img2 = slot2?.image || slot1?.image || null;
  const label1 = stripDecorativeEmojis(slot1?.label) || 'Mẫu 1';
  const label2 = stripDecorativeEmojis(slot2?.label) || 'Mẫu 2';
  const cleanTheme = stripDecorativeEmojis(themeBadge);

  const renderPhoto = (rawUri: any, alt: string) => {
    const resolvedStr = resolveImageUri(rawUri);
    if (!rawUri && !resolvedStr) {
      return (
        <View style={styles.photoFallback}>
          <Text style={styles.photoFallbackText}>Len thủ công</Text>
        </View>
      );
    }
    if (Platform.OS === 'web' && resolvedStr) {
      return React.createElement('img', {
        src: resolvedStr,
        alt,
        decoding: 'async',
        draggable: false,
        style: {
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          display: 'block',
          userSelect: 'none',
        },
      });
    }
    return (
      <Image
        source={typeof rawUri === 'string' ? { uri: rawUri } : (rawUri as any)}
        style={styles.nativePhoto}
        resizeMode="contain"
      />
    );
  };

  return (
    <View style={[styles.studioCanvas, compact && styles.studioCanvasCompact]}>
      {/* Uppercase Micro Header + Pill Shuffle Button */}
      <View style={styles.topHeaderBar}>
        <Text style={styles.headerSubtitle} numberOfLines={1}>
          {(cleanTheme || 'Xem trước cặp phối').toUpperCase()}
        </Text>
        {onRandomize && (
          <TouchableOpacity
            style={styles.randomBtn}
            onPress={onRandomize}
            activeOpacity={0.82}>
            <Shuffle size={13} color="#5C3A28" />
            <Text style={styles.randomBtnText}>Đổi cặp gợi ý</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Center Dual Square Cards + Floating White Plus Badge */}
      <View style={styles.stageRow}>
        {/* Card 1 */}
        <View style={styles.polaroidCard}>
          <View style={styles.polaroidPhotoBox}>
            {renderPhoto(img1, label1)}
          </View>
          <View style={styles.polaroidCaptionBox}>
            <Text style={styles.polaroidCaptionTitle} numberOfLines={1}>
              {label1}
            </Text>
          </View>
        </View>

        {/* Center Floating Plus Icon */}
        <View style={styles.plusConnectorCircle}>
          <Plus size={14} color="#5C3A28" strokeWidth={2.5} />
        </View>

        {/* Card 2 */}
        <View style={styles.polaroidCard}>
          <View style={styles.polaroidPhotoBox}>
            {renderPhoto(img2, label2)}
          </View>
          <View style={styles.polaroidCaptionBox}>
            <Text style={styles.polaroidCaptionTitle} numberOfLines={1}>
              {label2}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

interface ComboSlotSelectorProps {
  slot1Candidates: ComboSlotCandidate[];
  slot2Candidates: ComboSlotCandidate[];
  selectedSlot1: ComboSlotCandidate | null;
  selectedSlot2: ComboSlotCandidate | null;
  onSelectSlot1: (c: ComboSlotCandidate) => void;
  onSelectSlot2: (c: ComboSlotCandidate) => void;
  customNote: string;
  onChangeCustomNote: (val: string) => void;
}

export function ComboSlotSelector({
  slot1Candidates,
  slot2Candidates,
  selectedSlot1,
  selectedSlot2,
  onSelectSlot1,
  onSelectSlot2,
  customNote,
  onChangeCustomNote,
}: ComboSlotSelectorProps) {
  const renderCandidateRow = (
    title: string,
    candidates: ComboSlotCandidate[],
    selected: ComboSlotCandidate | null,
    onSelect: (c: ComboSlotCandidate) => void
  ) => {
    if (candidates.length === 0) return null;
    const selectedLabel = stripDecorativeEmojis(
      selected?.label || candidates[0]?.label
    );
    // Only display individual unit prices on cards when candidates in this row have mixed price tiers
    const distinctPrices = new Set(
      candidates
        .map((c) => Number(c.unitPrice) || 0)
        .filter((price) => price > 0)
    );
    const hasMixedPrices = distinctPrices.size > 1;

    return (
      <View style={styles.slotSection}>
        <View style={styles.slotHeaderRow}>
          <Text style={styles.slotHeaderTitle}>{title}</Text>
          <Text style={styles.slotHeaderSelectedWrap} numberOfLines={1}>
            Đang chọn:{' '}
            <Text style={styles.slotHeaderSelectedValue}>{selectedLabel}</Text>
          </Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.candidatesScrollRow}>
          {candidates.map((cand) => {
            const active = selected?.id === cand.id;
            const cleanCandLabel =
              stripDecorativeEmojis(cand.label) || cand.label;
            return (
              <TouchableOpacity
                key={cand.id}
                style={[styles.candCard, active && styles.candCardActive]}
                onPress={() => onSelect(cand)}
                activeOpacity={0.82}>
                {active ? (
                  <View style={styles.candCheckBadge}>
                    <Check size={10} color="#FFFFFF" strokeWidth={3} />
                  </View>
                ) : null}
                <View style={styles.candThumbBox}>
                  {cand.image ? (
                    Platform.OS === 'web' && resolveImageUri(cand.image) ? (
                      React.createElement('img', {
                        src: resolveImageUri(cand.image)!,
                        alt: cleanCandLabel,
                        loading: 'lazy',
                        decoding: 'async',
                        style: {
                          width: '100%',
                          height: '100%',
                          objectFit: 'contain',
                          display: 'block',
                        },
                      })
                    ) : (
                      <Image
                        source={
                          typeof cand.image === 'string'
                            ? { uri: cand.image }
                            : (cand.image as any)
                        }
                        style={styles.nativePhoto}
                        resizeMode="contain"
                      />
                    )
                  ) : (
                    <View style={styles.photoFallback}>
                      <Text style={styles.photoFallbackSmall}>Len</Text>
                    </View>
                  )}
                </View>
                <Text
                  style={[styles.candLabel, active && styles.candLabelActive]}
                  numberOfLines={hasMixedPrices ? 1 : 2}>
                  {cleanCandLabel}
                </Text>
                {hasMixedPrices && cand.unitPrice && cand.unitPrice > 0 ? (
                  <Text
                    style={[
                      styles.candUnitPrice,
                      active && styles.candUnitPriceActive,
                    ]}
                    numberOfLines={1}>
                    {formatVND(cand.unitPrice)}
                  </Text>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  return (
    <View style={styles.selectorContainer}>
      <View style={styles.selectorBannerCol}>
        <Text style={styles.selectorBannerTitle}>Phối 2 mẫu trong Combo</Text>
        <Text style={styles.selectorBannerSub}>
          Chạm vào từng mẫu để xem ảnh ghép trực tiếp ở trên
        </Text>
      </View>

      {renderCandidateRow(
        'Chọn mẫu thứ 1',
        slot1Candidates,
        selectedSlot1,
        onSelectSlot1
      )}

      {renderCandidateRow(
        'Chọn mẫu thứ 2',
        slot2Candidates,
        selectedSlot2,
        onSelectSlot2
      )}

      <View style={styles.noteInputWrap}>
        <Text style={styles.noteInputLabel}>
          Ghi chú mẫu phối (tự động điền hoặc gõ thêm yêu cầu)
        </Text>
        <TextInput
          style={styles.noteInput}
          placeholder="Ví dụ: Bạch Dương + Kim Ngưu..."
          placeholderTextColor="#A3907E"
          value={customNote}
          onChangeText={onChangeCustomNote}
          maxLength={60}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  studioCanvas: {
    width: '100%',
    backgroundColor: '#F2EAE0',
    padding: 14,
    gap: 12,
  },
  studioCanvasCompact: {
    borderRadius: 20,
    padding: 10,
  },
  topHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 2,
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.1,
    color: '#7A6A5E',
    flexShrink: 1,
  },
  randomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8DFD3',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    ...SHADOWS.small,
  },
  randomBtnText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#5C3A28',
  },
  stageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    position: 'relative',
  },
  polaroidCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(232, 223, 211, 0.7)',
    ...SHADOWS.small,
  },
  polaroidPhotoBox: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#FDF9F3',
    position: 'relative',
  },
  nativePhoto: {
    width: '100%',
    height: '100%',
  },
  photoFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FDF9F3',
  },
  photoFallbackText: {
    fontSize: 12,
    color: '#7A6A5E',
    fontWeight: '600',
  },
  photoFallbackSmall: {
    fontSize: 11,
    color: '#7A6A5E',
    fontWeight: '600',
  },
  polaroidCaptionBox: {
    paddingTop: 8,
    paddingBottom: 0,
    paddingHorizontal: 2,
    alignItems: 'center',
  },
  polaroidCaptionTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2C1E16',
    textAlign: 'center',
    lineHeight: 16,
  },
  plusConnectorCircle: {
    position: 'absolute',
    left: '50%',
    top: '43%',
    transform: [{ translateX: -14 }, { translateY: -14 }],
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8DFD3',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    ...SHADOWS.small,
  },
  selectorContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8DFD3',
    padding: 16,
    gap: 16,
    ...SHADOWS.small,
  },
  selectorBannerCol: {
    gap: 3,
  },
  selectorBannerTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2C1E16',
  },
  selectorBannerSub: {
    fontSize: 12,
    color: '#7A6A5E',
    lineHeight: 17,
  },
  slotSection: {
    gap: 8,
  },
  slotHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  slotHeaderTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2C1E16',
  },
  slotHeaderSelectedWrap: {
    fontSize: 12,
    color: '#7A6A5E',
    flexShrink: 1,
  },
  slotHeaderSelectedValue: {
    fontWeight: '600',
    color: '#5C3A28',
  },
  candidatesScrollRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    paddingVertical: 2,
  },
  candCard: {
    position: 'relative',
    width: 96,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: '#E8DFD3',
    alignItems: 'center',
    gap: 6,
  },
  candCardActive: {
    borderColor: '#5C3A28',
    backgroundColor: '#F7F1E8',
    ...SHADOWS.small,
  },
  candCheckBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    zIndex: 10,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#5C3A28',
    alignItems: 'center',
    justifyContent: 'center',
  },
  candThumbBox: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#FAF6F0',
  },
  candLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#2C1E16',
    textAlign: 'center',
    lineHeight: 15,
  },
  candLabelActive: {
    fontWeight: '700',
    color: '#2C1E16',
  },
  candUnitPrice: {
    fontSize: 10.5,
    fontWeight: '500',
    color: '#7A6A5E',
  },
  candUnitPriceActive: {
    color: '#5C3A28',
    fontWeight: '600',
  },
  noteInputWrap: {
    gap: 6,
    paddingTop: 2,
  },
  noteInputLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#7A6A5E',
  },
  noteInput: {
    backgroundColor: 'rgba(250, 246, 240, 0.8)',
    borderWidth: 1,
    borderColor: '#E8DFD3',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: '500',
    color: '#2C1E16',
    minWidth: 0,
  },
});
