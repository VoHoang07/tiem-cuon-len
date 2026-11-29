import { SPACING } from '@/constants/theme';
import React from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

const EDITORIAL_SERIF_FONT = Platform.select({
  web: "'Playfair Display', 'Lora', Georgia, 'Times New Roman', serif",
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
});

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
}

export function SectionHeader({ title, subtitle }: SectionHeaderProps) {
  const { width } = useWindowDimensions();
  const isMobile = width > 0 && width < 640;

  return (
    <View style={[styles.container, isMobile && styles.containerMobile]}>
      <View style={styles.leftRow}>
        <View style={styles.accentBar} />
        <View>
          <Text style={[styles.title, isMobile && styles.titleMobile]}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      <View style={styles.line} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: SPACING.lg,
    paddingBottom: 12,
    gap: 12,
  },
  containerMobile: {
    paddingHorizontal: 12,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  accentBar: {
    width: 3,
    height: 20,
    borderRadius: 2,
    backgroundColor: '#7C4D34',
  },
  title: {
    fontFamily: EDITORIAL_SERIF_FONT,
    fontSize: 21,
    fontWeight: '700',
    color: '#2C1E16',
    letterSpacing: -0.3,
  },
  titleMobile: {
    fontSize: 18,
  },
  subtitle: {
    fontSize: 12.5,
    color: '#6B5344',
    marginTop: 2,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(44, 30, 22, 0.09)',
  },
});
