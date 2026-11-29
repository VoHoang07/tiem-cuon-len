import { SHADOWS } from '@/constants/theme';
import { Category } from '@/types/product';
import { getCategoryEmoji, getCategoryLabel } from '@/utils/getCategoryEmoji';
import React, { useRef } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, type ViewStyle } from 'react-native';

interface CategoryChipsProps {
  categories: Category[];
  selected: Category;
  onSelect: (category: Category) => void;
}

export function CategoryChips({ categories, selected, onSelect }: CategoryChipsProps) {
  const scrollRef = useRef<ScrollView | null>(null);
  const { width } = useWindowDimensions();
  const isMobile = width > 0 && width < 640;

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={Platform.OS === 'web' ? ({ cursor: 'grab', userSelect: 'none' } as any) : undefined}
      contentContainerStyle={[styles.container, isMobile && styles.containerMobile]}>
      {categories.map((cat, idx) => {
        const isSelected = selected === cat;
        const emoji = cat === 'All' ? '✨' : getCategoryEmoji(cat);
        return (
          <TouchableOpacity
            key={cat}
            style={[styles.chip, isSelected && styles.chipSelected]}
            onPress={() => {
              onSelect(cat);
              try {
                scrollRef.current?.scrollTo({
                  x: Math.max(0, idx * 110 - 120),
                  animated: true,
                });
              } catch {
                // ignore
              }
            }}
            activeOpacity={0.75}>
            <Text style={styles.emoji}>{emoji}</Text>
            <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
              {getCategoryLabel(cat)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 24,
    gap: 8,
    paddingVertical: 10,
  },
  containerMobile: {
    paddingHorizontal: 12,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(226, 213, 195, 0.75)',
    minHeight: 40,
    ...Platform.select<ViewStyle>({
      web: { backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' } as any,
      default: {},
    }),
  },
  chipSelected: {
    backgroundColor: '#6B442A',
    borderColor: '#6B442A',
    ...SHADOWS.small,
  },
  emoji: {
    fontSize: 14,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#5C4537',
  },
  chipTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
