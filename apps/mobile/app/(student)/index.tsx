import { useRouter } from 'expo-router';
import { Alert,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const C = {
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
  paleGold: '#FFF8E8',
};

function Icon({ symbol, color = C.emerald, size = 22 }: { symbol: string; color?: string; size?: number }) {
  return <Text accessible={false} style={{ color, fontSize: size, fontWeight: '800' }}>{symbol}</Text>;
}

function SectionHeading({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.sectionAction}>
          <Text style={styles.sectionActionText}>{action}</Text>
          <Text style={styles.sectionActionArrow}>←</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Metric({ symbol, label, value, accent }: { symbol: string; label: string; value: string; accent: string }) {
  return (
    <View style={styles.metric}>
      <Icon symbol={symbol} color={accent} size={24} />
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function TaskCard({
  title,
  subtitle,
  badge,
  symbol,
  tone,
  onPress,
}: {
  title: string;
  subtitle: string;
  badge: string;
  symbol: string;
  tone: 'mint' | 'gold';
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title + '، ' + subtitle}
      onPress={onPress}
      style={({ pressed }) => [
        styles.taskCard,
        tone === 'gold' && styles.taskCardGold,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.taskIcon, tone === 'gold' && styles.taskIconGold]}>
        <Icon symbol={symbol} color={tone === 'gold' ? C.gold : C.emerald} size={30} />
      </View>
      <View style={styles.taskCopy}>
        <Text style={styles.taskBadge}>{badge}</Text>
        <Text style={styles.taskTitle}>{title}</Text>
        <Text style={styles.taskSubtitle}>{subtitle}</Text>
      </View>
      <View style={[styles.taskArrow, tone === 'gold' && styles.taskArrowGold]}>
        <Text style={styles.taskArrowText}>←</Text>
      </View>
    </Pressable>
  );
}

export default function StudentHomeScreen() {
  const router = useRouter();

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={C.deep} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View pointerEvents="none" style={styles.heroGlow} />
          <View pointerEvents="none" style={styles.heroWave} />
          <View pointerEvents="none" style={styles.heroLeafOne} />
          <View pointerEvents="none" style={styles.heroLeafTwo} />

          <View style={styles.topBar}>
            <View style={styles.brand}>
              <View style={styles.brandMark}><Text style={styles.brandMarkText}>H</Text></View>
              <Text style={styles.brandName}>Hifzroom</Text>
            </View>
            <View style={styles.topActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="الإشعارات"
                onPress={() => Alert.alert('الإشعارات', 'خدمة الإشعارات غير مفعّلة في هذه النسخة.')}
                style={styles.notificationButton}
              >
                <Icon symbol="♢" color={C.white} size={28} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="حسابي"
                onPress={() => router.push('/(student)/profile')}
                style={styles.avatar}
              >
                <Text style={styles.avatarText}>ط</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.heroCopy}>
            <Text style={styles.greeting}>مرحبًا، يا بطل!</Text>
            <Text style={styles.greetingSub}>خطوة جميلة أخرى في رحلتك مع القرآن</Text>
            <View style={styles.encouragement}>
              <Text style={styles.encouragementText}>كل آية تحفظها نورٌ لقلبك</Text>
              <Text style={styles.star}>★</Text>
            </View>
          </View>
        </View>

        <View style={styles.metricsCard}>
          <Metric symbol="♛" label="مرحلة مكتملة" value="—" accent={C.gold} />
          <View style={styles.metricDivider} />
          <Metric symbol="▦" label="مهام هذا الأسبوع" value="—" accent={C.emerald} />
          <View style={styles.metricDivider} />
          <View style={styles.progressMetric}>
            <View style={styles.progressRing}>
              <Text style={styles.progressValue}>—</Text>
            </View>
            <Text style={styles.metricLabel}>إنجازك</Text>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.journeyCard}>
            <View pointerEvents="none" style={styles.journeySky} />
            <View pointerEvents="none" style={styles.journeyHillBack} />
            <View pointerEvents="none" style={styles.journeyHillFront} />
            <View style={styles.journeyHeading}>
              <Text style={styles.journeyTitle}>رحلة الحفظ</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/(student)/journey')}
                style={styles.journeyDetails}
              >
                <Text style={styles.journeyDetailsText}>عرض التفاصيل</Text>
                <Text style={styles.journeyDetailsArrow}>←</Text>
              </Pressable>
            </View>
            <View style={styles.pathArea}>
              <View style={styles.pathTrack} />
              <View style={[styles.pathNode, styles.pathNodeOne]}><Text style={styles.nodeText}>1</Text></View>
              <View style={[styles.pathNode, styles.pathNodeTwo]}><Text style={styles.nodeText}>2</Text></View>
              <View style={[styles.pathNode, styles.pathNodeThree]}><Text style={styles.nodeText}>3</Text></View>
              <View style={styles.bookIllustration}>
                <Text style={styles.bookSymbol}>▤</Text>
                <Text style={styles.bookStand}>⌑</Text>
              </View>
            </View>
            <View style={styles.currentStagePill}>
              <Text style={styles.currentStageText}>ابدأ من سورة الفاتحة</Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <SectionHeading title="ماذا ستنجز اليوم؟" />
          <View style={styles.tasksRow}>
            <TaskCard
              title="التسميع"
              subtitle="نشاط مقترح"
              badge="اختبر تلاوتك"
              symbol="♫"
              tone="mint"
              onPress={() => router.push('/(student)/quran')}
            />
            <TaskCard
              title="مراجعة الحفظ"
              subtitle="نشاط مقترح"
              badge="ثبّت ما تعلمته"
              symbol="▤"
              tone="gold"
              onPress={() => router.push('/(student)/journey')}
            />
          </View>
        </View>

        <View style={styles.messageCard}>
          <View style={styles.messageIcon}>
            <Icon symbol="•••" color={C.white} size={20} />
          </View>
          <View style={styles.messageCopy}>
            <Text style={styles.messageTitle}>رسالة من معلمك</Text>
            <Text style={styles.messageBody}>لا توجد رسالة جديدة من معلمك حاليًا.</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="فتح التواصل مع المعلم"
            onPress={() => router.push('/(student)/communication')}
            style={styles.messageOpen}
          >
            <Text style={styles.messageOpenText}>←</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.surface },
  scroll: { flex: 1 },
  content: { paddingBottom: 20 },
  hero: {
    minHeight: 262,
    paddingTop: 18,
    paddingHorizontal: 20,
    paddingBottom: 28,
    backgroundColor: C.deep,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  heroGlow: {
    position: 'absolute',
    width: 330,
    height: 270,
    borderRadius: 180,
    top: -120,
    left: -70,
    backgroundColor: C.bright,
    opacity: 0.78,
  },
  heroWave: {
    position: 'absolute',
    width: 420,
    height: 250,
    borderRadius: 220,
    top: -145,
    right: -125,
    backgroundColor: C.emerald,
    opacity: 0.72,
    transform: [{ rotate: '-18deg' }],
  },
  heroLeafOne: {
    position: 'absolute',
    width: 34,
    height: 76,
    left: 22,
    bottom: 28,
    borderTopLeftRadius: 34,
    borderBottomRightRadius: 34,
    backgroundColor: '#7DBD75',
    opacity: 0.55,
    transform: [{ rotate: '24deg' }],
  },
  heroLeafTwo: {
    position: 'absolute',
    width: 26,
    height: 58,
    left: 53,
    bottom: 20,
    borderTopLeftRadius: 28,
    borderBottomRightRadius: 28,
    backgroundColor: '#B5D88B',
    opacity: 0.5,
    transform: [{ rotate: '48deg' }],
  },
  topBar: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkText: { color: C.emerald, fontSize: 26, fontWeight: '900' },
  brandName: { color: C.white, fontSize: 19, fontWeight: '900' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  notificationButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 24,
    backgroundColor: '#F6EEDC',
    borderWidth: 2,
    borderColor: '#DCEFE6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: C.deep, fontSize: 19, fontWeight: '900' },
  heroCopy: { alignItems: 'flex-end', marginTop: 28, zIndex: 2 },
  greeting: { color: C.white, fontSize: 26, fontWeight: '900', textAlign: 'right' },
  greetingSub: { color: '#E0F2EA', fontSize: 13, marginTop: 7, textAlign: 'right' },
  encouragement: { flexDirection: 'row-reverse', alignItems: 'center', gap: 7, marginTop: 8 },
  encouragementText: { color: '#D5EDE2', fontSize: 12 },
  star: { color: '#F4D36B', fontSize: 19 },
  metricsCard: {
    marginHorizontal: 16,
    marginTop: -22,
    minHeight: 112,
    backgroundColor: C.white,
    borderRadius: 24,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 7,
    elevation: 4,
    shadowColor: '#123E32',
    shadowOpacity: 0.09,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    zIndex: 3,
  },
  metric: { flex: 1, alignItems: 'center', gap: 3 },
  metricValue: { color: C.text, fontSize: 21, fontWeight: '900' },
  metricLabel: { color: C.secondary, fontSize: 10, textAlign: 'center' },
  metricDivider: { width: 1, height: 58, backgroundColor: C.border },
  progressMetric: { flex: 1, alignItems: 'center', gap: 4 },
  progressRing: {
    width: 58,
    height: 58,
    borderRadius: 30,
    borderWidth: 5,
    borderColor: '#BFE4D5',
    borderTopColor: C.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressValue: { color: C.text, fontSize: 15, fontWeight: '900' },
  section: { marginHorizontal: 16, marginTop: 20 },
  sectionHeading: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { color: C.text, fontSize: 18, fontWeight: '900', textAlign: 'right' },
  sectionAction: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, backgroundColor: C.mint, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  sectionActionText: { color: C.deep, fontSize: 12, fontWeight: '800' },
  sectionActionArrow: { color: C.emerald, fontSize: 16 },
  journeyCard: {
    height: 264,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#DFF5EE',
    borderWidth: 2,
    borderColor: C.white,
    elevation: 3,
    shadowColor: '#174A3B',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  journeySky: { ...StyleSheet.absoluteFillObject, backgroundColor: '#D9F3F0' },
  journeyHillBack: {
    position: 'absolute',
    left: -40,
    right: -30,
    bottom: -24,
    height: 160,
    borderTopLeftRadius: 150,
    borderTopRightRadius: 110,
    backgroundColor: '#A6DDAF',
    transform: [{ rotate: '-5deg' }],
  },
  journeyHillFront: {
    position: 'absolute',
    left: -25,
    right: -35,
    bottom: -66,
    height: 155,
    borderTopLeftRadius: 120,
    borderTopRightRadius: 160,
    backgroundColor: '#4DAF79',
    transform: [{ rotate: '4deg' }],
  },
  journeyHeading: { position: 'absolute', top: 16, left: 16, right: 16, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', zIndex: 2 },
  journeyTitle: { color: C.deep, fontSize: 19, fontWeight: '900' },
  journeyDetails: { flexDirection: 'row-reverse', alignItems: 'center', gap: 4, backgroundColor: '#E9F7F0', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8 },
  journeyDetailsText: { color: C.deep, fontSize: 11, fontWeight: '800' },
  journeyDetailsArrow: { color: C.emerald, fontSize: 14 },
  pathArea: { position: 'absolute', left: 14, right: 14, top: 76, height: 126 },
  pathTrack: {
    position: 'absolute',
    left: 16,
    right: 90,
    top: 65,
    height: 20,
    borderRadius: 15,
    backgroundColor: '#FFF9D9',
    transform: [{ rotate: '-15deg' }],
  },
  pathNode: { position: 'absolute', width: 36, height: 36, borderRadius: 20, backgroundColor: C.emerald, borderWidth: 3, borderColor: '#E8FFF4', alignItems: 'center', justifyContent: 'center', elevation: 3 },
  pathNodeOne: { left: 16, top: 78 },
  pathNodeTwo: { left: 105, top: 49 },
  pathNodeThree: { left: 192, top: 17, backgroundColor: C.gold, width: 44, height: 44 },
  nodeText: { color: C.white, fontSize: 13, fontWeight: '900' },
  bookIllustration: { position: 'absolute', right: 4, top: 0, width: 104, height: 82, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7EBCB', borderRadius: 18, transform: [{ rotate: '4deg' }] },
  bookSymbol: { color: '#246C56', fontSize: 54, fontWeight: '900' },
  bookStand: { color: '#795438', fontSize: 30, marginTop: -24 },
  currentStagePill: { position: 'absolute', right: 18, bottom: 17, backgroundColor: '#F5D15E', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9, zIndex: 3 },
  currentStageText: { color: '#4C421E', fontSize: 12, fontWeight: '900' },
  tasksRow: { flexDirection: 'row-reverse', gap: 10 },
  taskCard: {
    flex: 1,
    minHeight: 136,
    backgroundColor: '#F3FAF6',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    elevation: 1,
  },
  taskCardGold: { backgroundColor: C.paleGold, borderColor: '#F0E5C9' },
  taskIcon: { position: 'absolute', left: 12, top: 20, width: 48, height: 48, borderRadius: 16, backgroundColor: '#E2F5EC', alignItems: 'center', justifyContent: 'center' },
  taskIconGold: { backgroundColor: '#FFF1C9' },
  taskCopy: { alignItems: 'flex-end', width: '100%', paddingLeft: 46, gap: 5 },
  taskBadge: { color: C.emerald, fontSize: 9, fontWeight: '800' },
  taskTitle: { color: C.text, fontSize: 14, fontWeight: '900', textAlign: 'right' },
  taskSubtitle: { color: C.secondary, fontSize: 11, textAlign: 'right' },
  taskArrow: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.emerald, alignItems: 'center', justifyContent: 'center' },
  taskArrowGold: { backgroundColor: C.gold },
  taskArrowText: { color: C.white, fontSize: 15, fontWeight: '900' },
  messageCard: {
    marginHorizontal: 16,
    marginTop: 18,
    minHeight: 84,
    borderRadius: 22,
    backgroundColor: '#EDF8F3',
    borderWidth: 1,
    borderColor: C.border,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: 12,
    gap: 10,
  },
  messageIcon: { width: 46, height: 46, borderRadius: 24, backgroundColor: C.bright, alignItems: 'center', justifyContent: 'center' },
  messageCopy: { flex: 1, alignItems: 'flex-end', gap: 5 },
  messageTitle: { color: C.text, fontSize: 14, fontWeight: '900' },
  messageBody: { color: C.secondary, fontSize: 11, textAlign: 'right' },
  messageOpen: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#D7EFE5', alignItems: 'center', justifyContent: 'center' },
  messageOpenText: { color: C.emerald, fontSize: 17, fontWeight: '900' },
  pressed: { opacity: 0.76, transform: [{ scale: 0.985 }] },
});
