import { useMemo } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

const COLORS = {
  deep: '#064C40',
  emerald: '#087C68',
  bright: '#20A88A',
  gold: '#D5A943',
  white: '#FFFFFF',
  mint: '#EAF5F1',
  text: '#173A32',
  secondary: '#64756F',
  border: '#E2ECE7',
  surface: '#F8FCFA',
};

type Metric = {
  icon: string;
  label: string;
  value: string;
  accent: string;
};

type ScheduleItem = {
  id: string;
  time: string;
  title: string;
  activity: string;
};

function SectionTitle({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={styles.sectionAction}
        >
          <Text style={styles.sectionActionText}>{action}</Text>
          <Text style={styles.sectionActionArrow}>←</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function MetricCard({ item }: { item: Metric }) {
  return (
    <View style={styles.metricItem}>
      <Text style={[styles.metricIcon, { color: item.accent }]}>{item.icon}</Text>
      <Text style={styles.metricValue}>{item.value}</Text>
      <Text style={styles.metricLabel}>{item.label}</Text>
    </View>
  );
}

function QuickAction({
  icon,
  label,
  tone,
  onPress,
}: {
  icon: string;
  label: string;
  tone: 'green' | 'gold';
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.quickAction,
        tone === 'gold' && styles.quickActionGold,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.quickIcon, tone === 'gold' && styles.quickIconGold]}>
        {icon}
      </Text>
      <Text style={styles.quickLabel}>{label}</Text>
    </Pressable>
  );
}

export default function TeacherHomeScreen() {
  const router = useRouter();

  // Keep the dashboard honest until real teacher endpoints are connected.
  const metrics = useMemo<Metric[]>(
    () => [
      { icon: '♟', label: 'طالبًا', value: '—', accent: COLORS.emerald },
      { icon: '▦', label: 'حلقات', value: '—', accent: COLORS.emerald },
      { icon: '✓', label: 'مهام معلقة', value: '—', accent: COLORS.gold },
      { icon: '▥', label: 'معدل الإنجاز', value: '—', accent: COLORS.emerald },
    ],
    [],
  );

  const schedule: ScheduleItem[] = [];

  const openUnavailable = (feature: string) => {
    Alert.alert(feature, 'هذه الوحدة ستُفعّل عند اكتمال ربطها بخدمات المشروع.');
  };

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.deep} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View pointerEvents="none" style={styles.heroGlow} />
          <View pointerEvents="none" style={styles.heroArcOne} />
          <View pointerEvents="none" style={styles.heroArcTwo} />
          <View style={styles.topBar}>
            <View style={styles.brandLockup}>
              <View style={styles.brandMark}>
                <Text style={styles.brandMarkText}>H</Text>
              </View>
              <Text style={styles.brandName}>Hifzroom</Text>
            </View>
            <View style={styles.topActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="الإشعارات"
                onPress={() => openUnavailable('الإشعارات')}
                style={styles.bellButton}
              >
                <Text style={styles.bellGlyph}>♧</Text>
                <View style={styles.notificationDot} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="الملف الشخصي"
                onPress={() => router.push('/(teacher)/profile')}
                style={styles.avatar}
              >
                <Text style={styles.avatarText}>م</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.heroCopy}>
            <Text style={styles.greeting}>مرحبًا، أستاذنا</Text>
            <Text style={styles.greetingSub}>نسأل الله أن يبارك في علمك وجهودك</Text>
          </View>

          <View pointerEvents="none" style={styles.architecture}>
            <View style={styles.archDome} />
            <View style={styles.archMinaretLeft} />
            <View style={styles.archMinaretRight} />
            <View style={styles.archBase} />
          </View>
          <View style={styles.heroPattern}>
            <Text style={styles.patternGlyph}>۞　۞　۞　۞　۞</Text>
          </View>
        </View>

        <View style={styles.metricsCard}>
          {metrics.map((item, index) => (
            <View key={item.label} style={styles.metricColumn}>
              <MetricCard item={item} />
              {index < metrics.length - 1 ? <View style={styles.metricDivider} /> : null}
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <SectionTitle
            title="جدول اليوم"
            action="عرض الكل"
            onAction={() => router.push('/(teacher)/recitations')}
          />
          <View style={styles.scheduleCard}>
            {schedule.length ? (
              schedule.map((item, index) => (
                <View key={item.id} style={styles.scheduleRow}>
                  <Text style={styles.scheduleTime}>{item.time}</Text>
                  <View style={styles.scheduleInfo}>
                    <Text style={styles.scheduleName}>{item.title}</Text>
                    <Text style={styles.scheduleActivity}>{item.activity}</Text>
                  </View>
                  <Text style={styles.rowChevron}>‹</Text>
                  {index < schedule.length - 1 ? <View style={styles.rowDivider} /> : null}
                </View>
              ))
            ) : (
              <View style={styles.emptySchedule}>
                <View style={styles.emptyIconWrap}>
                  <Text style={styles.emptyIcon}>▦</Text>
                </View>
                <Text style={styles.emptyTitle}>لا توجد مواعيد مسجلة اليوم</Text>
                <Text style={styles.emptyDescription}>
                  ستظهر هنا الحلقات والجلسات بعد ربط جدول المعلم.
                </Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.recitationCard}>
          <View style={styles.recitationArt}>
            <View style={styles.micHaloOuter} />
            <View style={styles.micHaloInner} />
            <Text style={styles.largeMic}>♩</Text>
          </View>
          <View style={styles.recitationCopy}>
            <Text style={styles.recitationTitle}>مركز التسميع والتقييم</Text>
            <Text style={styles.recitationSubtitle}>جلسات التسميع القادمة</Text>
            <Text style={styles.recitationBody}>لا توجد جلسات تنتظر المراجعة حاليًا.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(teacher)/tasks')}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.primaryButtonText}>إدارة الجلسات　←</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.quickGrid}>
          <QuickAction
            icon="▥"
            label="تقارير الطلاب"
            tone="green"
            onPress={() => router.push('/(teacher)/students')}
          />
          <QuickAction
            icon="♟"
            label="إدارة الحلقات"
            tone="gold"
            onPress={() => router.push('/(teacher)/classrooms')}
          />
          <QuickAction
            icon="•••"
            label="التواصل"
            tone="green"
            onPress={() => openUnavailable('التواصل')}
          />
          <QuickAction
            icon="⚙"
            label="الإعدادات"
            tone="green"
            onPress={() => router.push('/(teacher)/profile')}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.surface },
  scroll: { flex: 1 },
  content: { paddingBottom: 24 },
  hero: {
    minHeight: 238,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 28,
    backgroundColor: COLORS.deep,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  heroGlow: {
    position: 'absolute',
    width: 310,
    height: 230,
    borderRadius: 180,
    top: -95,
    left: -55,
    backgroundColor: '#168B78',
    opacity: 0.7,
  },
  heroArcOne: {
    position: 'absolute',
    width: 390,
    height: 250,
    borderRadius: 220,
    top: -150,
    right: -115,
    borderWidth: 1,
    borderColor: '#8CCDB8',
    opacity: 0.45,
    transform: [{ rotate: '-18deg' }],
  },
  heroArcTwo: {
    position: 'absolute',
    width: 270,
    height: 180,
    borderRadius: 150,
    bottom: -120,
    left: -65,
    backgroundColor: '#087C68',
    opacity: 0.55,
  },
  topBar: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandMark: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkText: { color: COLORS.emerald, fontSize: 25, fontWeight: '900' },
  brandName: { color: COLORS.white, fontSize: 19, fontWeight: '800' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  bellButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  bellGlyph: { color: COLORS.white, fontSize: 29 },
  notificationDot: {
    position: 'absolute',
    top: 5,
    right: 6,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#E84B4B',
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#D8EDE4',
    backgroundColor: '#F4F8F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: COLORS.deep, fontSize: 18, fontWeight: '800' },
  heroCopy: { alignItems: 'flex-end', marginTop: 24, zIndex: 2 },
  greeting: { color: COLORS.white, fontSize: 25, fontWeight: '900', textAlign: 'right' },
  greetingSub: {
    color: '#E2F3EC',
    fontSize: 13,
    marginTop: 7,
    textAlign: 'right',
  },
  architecture: {
    position: 'absolute',
    left: 12,
    bottom: 0,
    width: 170,
    height: 116,
    opacity: 0.28,
  },
  archDome: {
    position: 'absolute',
    left: 50,
    bottom: 25,
    width: 60,
    height: 60,
    borderTopLeftRadius: 35,
    borderTopRightRadius: 35,
    backgroundColor: '#D5A943',
  },
  archMinaretLeft: {
    position: 'absolute',
    left: 18,
    bottom: 16,
    width: 10,
    height: 82,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: '#E4D4A5',
  },
  archMinaretRight: {
    position: 'absolute',
    left: 132,
    bottom: 16,
    width: 10,
    height: 82,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: '#E4D4A5',
  },
  archBase: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 170,
    height: 30,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: '#D7E8D9',
  },
  heroPattern: { position: 'absolute', right: 15, bottom: 18, opacity: 0.12 },
  patternGlyph: { color: COLORS.white, fontSize: 18 },
  metricsCard: {
    marginHorizontal: 16,
    marginTop: -19,
    minHeight: 108,
    borderRadius: 24,
    backgroundColor: COLORS.white,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 5,
    elevation: 4,
    shadowColor: '#123E32',
    shadowOpacity: 0.09,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    zIndex: 3,
  },
  metricColumn: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  metricItem: { flex: 1, alignItems: 'center', gap: 3 },
  metricIcon: { fontSize: 23, fontWeight: '900' },
  metricValue: { color: COLORS.text, fontSize: 21, fontWeight: '900' },
  metricLabel: { color: COLORS.secondary, fontSize: 10, textAlign: 'center' },
  metricDivider: { width: 1, height: 55, backgroundColor: COLORS.border },
  section: { marginTop: 22, marginHorizontal: 16 },
  sectionHeading: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '900' },
  sectionAction: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.mint,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
  },
  sectionActionText: { color: COLORS.deep, fontSize: 12, fontWeight: '800' },
  sectionActionArrow: { color: COLORS.emerald, fontSize: 16 },
  scheduleCard: {
    backgroundColor: COLORS.white,
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    elevation: 2,
    shadowColor: '#123E32',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  scheduleRow: {
    minHeight: 66,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  scheduleTime: { color: COLORS.text, fontSize: 14, fontWeight: '800', minWidth: 72, textAlign: 'right' },
  scheduleInfo: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: COLORS.mint,
    borderRadius: 24,
    paddingVertical: 8,
  },
  scheduleName: { color: COLORS.text, fontSize: 13, fontWeight: '800' },
  scheduleActivity: { color: COLORS.secondary, fontSize: 11, marginTop: 2 },
  rowChevron: { color: COLORS.emerald, fontSize: 24, width: 22, textAlign: 'center' },
  rowDivider: { display: 'none' },
  emptySchedule: { minHeight: 124, alignItems: 'center', justifyContent: 'center', padding: 14, gap: 5 },
  emptyIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIcon: { color: COLORS.emerald, fontSize: 19 },
  emptyTitle: { color: COLORS.text, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  emptyDescription: { color: COLORS.secondary, fontSize: 11, textAlign: 'center', lineHeight: 18 },
  recitationCard: {
    marginHorizontal: 16,
    marginTop: 18,
    minHeight: 170,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#F3FBF7',
    borderWidth: 1,
    borderColor: '#D7EAE1',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: 14,
  },
  recitationArt: {
    width: '37%',
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micHaloOuter: {
    position: 'absolute',
    width: 125,
    height: 125,
    borderRadius: 70,
    borderWidth: 15,
    borderColor: '#D5F1E4',
  },
  micHaloInner: {
    position: 'absolute',
    width: 92,
    height: 92,
    borderRadius: 50,
    borderWidth: 12,
    borderColor: '#E6F7EF',
  },
  largeMic: { color: COLORS.emerald, fontSize: 68, fontWeight: '900' },
  recitationCopy: { flex: 1, alignItems: 'flex-end', gap: 6 },
  recitationTitle: { color: COLORS.deep, fontSize: 16, fontWeight: '900', textAlign: 'right' },
  recitationSubtitle: { color: COLORS.text, fontSize: 13, fontWeight: '800', textAlign: 'right' },
  recitationBody: { color: COLORS.secondary, fontSize: 11, textAlign: 'right' },
  primaryButton: {
    backgroundColor: COLORS.deep,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    marginTop: 2,
  },
  primaryButtonText: { color: COLORS.white, fontSize: 11, fontWeight: '800' },
  quickGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', marginHorizontal: 12, marginTop: 18, gap: 8 },
  quickAction: {
    width: '48%',
    minHeight: 76,
    flexGrow: 1,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 9,
    gap: 4,
    elevation: 1,
  },
  quickActionGold: { backgroundColor: '#FFFBF0', borderColor: '#F1E4C7' },
  quickIcon: { color: COLORS.emerald, fontSize: 23, fontWeight: '900' },
  quickIconGold: { color: COLORS.gold },
  quickLabel: { color: COLORS.text, fontSize: 12, fontWeight: '800' },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
});
