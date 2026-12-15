import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MOBILE_RUNTIME_CONFIG } from '../src/config/runtime-config';
import { BrandLogo } from './brand-logo';
import { AppIcon } from './app-icon';

const C = {
  deep: '#064C40',
  emerald: '#087C68',
  bright: '#20A88A',
  gold: '#D5A943',
  white: '#FFFFFF',
  mint: '#EAF5F1',
  cream: '#FFF8E9',
  text: '#173A32',
  muted: '#64756F',
  border: '#E2ECE7',
  surface: '#F8FCFA',
  blue: '#EAF3FA',
  blueText: '#386782',
  softGold: '#FFF6DF',
  softRed: '#FCEDEB',
  red: '#A34D43',
};

type PreviewRole = 'student' | 'teacher';
type PreviewTone = 'green' | 'gold' | 'blue' | 'muted' | 'red';

export function WorkspacePage({
  role,
  title,
  subtitle,
  onBack,
  children,
}: {
  role: PreviewRole;
  title: string;
  subtitle: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <BrandLogo surface="dark" orientation="horizontal" width={142} height={44} />
            <Pressable accessibilityRole="button" accessibilityLabel="العودة إلى الرئيسية"
              onPress={onBack} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
              <AppIcon name="arrowLeft" color={C.white} size={17} />
              <Text style={styles.backText}>الرئيسية</Text>
            </Pressable>
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>{role === 'student' ? 'STUDENT SPACE' : 'TEACHER SPACE'} · HIFZROOM</Text>
            <Text style={styles.pageTitle}>{title}</Text>
            <Text style={styles.pageSubtitle}>{subtitle}</Text>
          </View>
          <View pointerEvents="none" style={styles.heroGlow} />
          <View pointerEvents="none" style={styles.heroArc} />
        </View>
        <View style={styles.body}>
          {children}
          <Text style={styles.footer}>Hifzroom · مساحة تعليمية آمنة</Text>
        </View>
      </ScrollView>
    </View>
  );
}

export function PreviewPage({
  role,
  title,
  subtitle,
  onBack,
  children,
}: {
  role: PreviewRole;
  title: string;
  subtitle: string;
  onBack: () => void;
  children: ReactNode;
}) {
  if (!MOBILE_RUNTIME_CONFIG.designPreviewEnabled) {
    return (
      <View style={styles.disabled}>
        <AppIcon name="lock" color={C.muted} size={28} />
        <Text style={styles.disabledTitle}>هذه الشاشة غير متاحة في إصدار الاستخدام</Text>
        <Text style={styles.disabledBody}>محتوى هذه الصفحة مخصص لمعاينة التصميم أثناء التطوير فقط.</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <BrandLogo surface="dark" orientation="horizontal" width={142} height={44} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="العودة إلى اختيار الواجهة"
              onPress={onBack}
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
            >
              <AppIcon name="arrowLeft" color={C.white} size={17} />
              <Text style={styles.backText}>المساحات</Text>
            </Pressable>
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>{role === 'student' ? 'STUDENT SPACE' : 'TEACHER SPACE'} · HIFZROOM</Text>
            <Text style={styles.pageTitle}>{title}</Text>
            <Text style={styles.pageSubtitle}>{subtitle}</Text>
          </View>
          <View pointerEvents="none" style={styles.heroGlow} />
          <View pointerEvents="none" style={styles.heroArc} />
        </View>

        <View style={styles.body}>
          <View style={styles.notice}>
            <View style={styles.noticeIcon}>
              <AppIcon name="info" color={C.emerald} size={17} />
            </View>
            <Text style={styles.noticeText}>
              معاينة تصميم فقط · جميع الأسماء والحالات والأرقام افتراضية ومحلية، لا تأتي من خادم ولا تُحفظ.
            </Text>
          </View>
          {children}
          <Text style={styles.footer}>Hifzroom · نموذج واجهة غير متصل بالخدمات الحقيقية</Text>
        </View>
      </ScrollView>
    </View>
  );
}

export function PreviewSection({
  title,
  subtitle,
  trailing,
  children,
}: {
  title: string;
  subtitle?: string;
  trailing?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <View style={styles.sectionCopy}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
        </View>
        {trailing ? <Text style={styles.trailing}>{trailing}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export function PreviewCard({
  children,
  tone = 'white',
}: {
  children: ReactNode;
  tone?: 'white' | 'mint' | 'cream';
}) {
  return (
    <View
      style={[
        styles.card,
        tone === 'mint' && styles.cardMint,
        tone === 'cream' && styles.cardCream,
      ]}
    >
      {children}
    </View>
  );
}

export function PreviewPill({
  label,
  tone = 'green',
}: {
  label: string;
  tone?: PreviewTone;
}) {
  return (
    <View
      style={[
        styles.pill,
        tone === 'gold' && styles.pillGold,
        tone === 'blue' && styles.pillBlue,
        tone === 'muted' && styles.pillMuted,
        tone === 'red' && styles.pillRed,
      ]}
    >
      <Text
        style={[
          styles.pillText,
          tone === 'gold' && styles.pillTextGold,
          tone === 'blue' && styles.pillTextBlue,
          tone === 'muted' && styles.pillTextMuted,
          tone === 'red' && styles.pillTextRed,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function PreviewMetric({
  label,
  value,
  icon,
  tone = 'green',
}: {
  label: string;
  value: string;
  icon: 'users' | 'book' | 'calendar' | 'check' | 'chart' | 'clock' | 'trophy' | 'clipboard';
  tone?: 'green' | 'gold';
}) {
  return (
    <View style={styles.metric}>
      <View style={[styles.metricIcon, tone === 'gold' && styles.metricIconGold]}>
        <AppIcon name={icon} color={tone === 'gold' ? '#A77B24' : C.emerald} size={19} />
      </View>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

export function PreviewProgress({
  value,
  label,
  tone = 'green',
}: {
  value: number;
  label: string;
  tone?: 'green' | 'gold';
}) {
  const safeValue = Math.max(0, Math.min(100, value));
  return (
    <View style={styles.progressWrap}>
      <View style={styles.progressLabels}>
        <Text style={styles.progressLabel}>{label}</Text>
        <Text style={styles.progressValue}>{safeValue}%</Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: safeValue }}
        style={styles.progressTrack}
      >
        <View
          style={[
            styles.progressFill,
            { width: safeValue + '%' },
            tone === 'gold' && styles.progressFillGold,
          ]}
        />
      </View>
    </View>
  );
}

export function PreviewRow({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: 'calendar' | 'clock' | 'users' | 'book' | 'shield' | 'bell' | 'settings' | 'check';
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowValue}>
        {icon ? <AppIcon name={icon} color={C.emerald} size={16} /> : null}
        <Text style={styles.rowValueText}>{value}</Text>
      </View>
      <Text style={styles.rowLabel}>{label}</Text>
    </View>
  );
}

export function PreviewEmptyState({
  title,
  body,
  icon = 'info',
}: {
  title: string;
  body: string;
  icon?: 'info' | 'book' | 'calendar' | 'search';
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <AppIcon name={icon} color={C.emerald} size={24} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
    </View>
  );
}

export const previewColors = C;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.cream },
  scrollContent: { flexGrow: 1, paddingBottom: 26 },
  hero: {
    minHeight: 218,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 30,
    backgroundColor: C.deep,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  heroTop: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  backButton: {
    minHeight: 42,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FFFFFF45',
    backgroundColor: '#FFFFFF15',
  },
  backText: { color: C.white, fontSize: 11, fontWeight: '800' },
  heroCopy: { alignItems: 'flex-end', marginTop: 30, zIndex: 2 },
  eyebrow: { color: '#BCE4D4', fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  pageTitle: { color: C.white, fontSize: 25, fontWeight: '900', marginTop: 7, textAlign: 'right' },
  pageSubtitle: { color: '#E0F2EA', fontSize: 12, lineHeight: 21, marginTop: 5, textAlign: 'right' },
  heroGlow: {
    position: 'absolute',
    top: -130,
    left: -80,
    width: 280,
    height: 250,
    borderRadius: 150,
    backgroundColor: C.bright,
    opacity: 0.5,
  },
  heroArc: {
    position: 'absolute',
    top: -135,
    right: -120,
    width: 330,
    height: 250,
    borderRadius: 180,
    borderWidth: 1,
    borderColor: '#B9E4D4',
    opacity: 0.28,
  },
  body: { paddingHorizontal: 17, paddingTop: 16, gap: 17 },
  notice: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: C.mint,
    borderRadius: 15,
    padding: 12,
    borderWidth: 1,
    borderColor: '#D7EDE3',
  },
  noticeIcon: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.white,
  },
  noticeText: { flex: 1, color: '#536E63', fontSize: 10, lineHeight: 18, textAlign: 'right' },
  section: { gap: 11 },
  sectionHeading: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionCopy: { flex: 1, alignItems: 'flex-end', gap: 3 },
  sectionTitle: { color: C.text, fontSize: 16, fontWeight: '900', textAlign: 'right' },
  sectionSubtitle: { color: C.muted, fontSize: 10, lineHeight: 16, textAlign: 'right' },
  trailing: { color: C.emerald, fontSize: 10, fontWeight: '800', paddingTop: 3 },
  card: {
    backgroundColor: C.white,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 19,
    padding: 14,
    gap: 10,
  },
  cardMint: { backgroundColor: '#F0F8F4', borderColor: '#DCEDE4' },
  cardCream: { backgroundColor: '#FFFCF4', borderColor: '#EEE4C9' },
  pill: { alignSelf: 'flex-start', backgroundColor: C.mint, borderRadius: 30, paddingHorizontal: 9, paddingVertical: 5 },
  pillGold: { backgroundColor: C.softGold },
  pillBlue: { backgroundColor: C.blue },
  pillMuted: { backgroundColor: '#EEF1EF' },
  pillRed: { backgroundColor: C.softRed },
  pillText: { color: C.emerald, fontSize: 9, fontWeight: '900' },
  pillTextGold: { color: '#8F6A22' },
  pillTextBlue: { color: C.blueText },
  pillTextMuted: { color: C.muted },
  pillTextRed: { color: C.red },
  metric: {
    minWidth: 88,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 17,
    paddingVertical: 12,
    paddingHorizontal: 6,
    gap: 4,
  },
  metricIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' },
  metricIconGold: { backgroundColor: C.softGold },
  metricValue: { color: C.text, fontSize: 19, fontWeight: '900' },
  metricLabel: { color: C.muted, fontSize: 9, fontWeight: '700', textAlign: 'center' },
  progressWrap: { gap: 7 },
  progressLabels: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  progressLabel: { color: C.muted, fontSize: 10, fontWeight: '700' },
  progressValue: { color: C.text, fontSize: 11, fontWeight: '900' },
  progressTrack: { height: 8, borderRadius: 8, backgroundColor: '#E9EFEB', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 8, backgroundColor: C.emerald },
  progressFillGold: { backgroundColor: C.gold },
  row: { minHeight: 39, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#EEF2EF' },
  rowLabel: { color: C.muted, fontSize: 11, fontWeight: '700', textAlign: 'right' },
  rowValue: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6 },
  rowValueText: { color: C.text, fontSize: 11, fontWeight: '800' },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 22, gap: 9 },
  emptyIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: C.text, fontSize: 14, fontWeight: '900', textAlign: 'center' },
  emptyBody: { color: C.muted, fontSize: 11, lineHeight: 19, textAlign: 'center' },
  footer: { color: '#98A79F', fontSize: 9, textAlign: 'center', paddingTop: 2 },
  disabled: { flex: 1, backgroundColor: C.cream, padding: 26, alignItems: 'center', justifyContent: 'center', gap: 12 },
  disabledTitle: { color: C.text, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  disabledBody: { color: C.muted, fontSize: 12, lineHeight: 20, textAlign: 'center' },
  pressed: { opacity: 0.74 },
});
