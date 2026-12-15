import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { StudentTabParamList } from '../../navigation/types';
import { AppIcon, type AppIconName } from '../../components/app-icon';
import { BrandLogo } from '../../components/brand-logo';
import { STUDENT_HOME_PREVIEW } from '../../data/home-preview-data';
import { MOBILE_RUNTIME_CONFIG } from '../../src/config/runtime-config';
import { ProgressRing } from '../../components/progress-ring';
import { PreviewBuildStamp } from '../../components/preview-build-stamp';
import { Alert,
  ImageBackground,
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

function Icon({ name, color = C.emerald, size = 22 }: { name: AppIconName; color?: string; size?: number }) {
  return <AppIcon name={name} color={color} size={size} />;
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

function Metric({ name, label, value, accent }: { name: AppIconName; label: string; value: string; accent: string }) {
  return (
    <View style={styles.metric}>
      <Icon name={name} color={accent} size={24} />
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function TaskCard({
  title,
  subtitle,
  badge,
  name,
  tone,
  onPress,
}: {
  title: string;
  subtitle: string;
  badge: string;
  name: AppIconName;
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
        <Icon name={name} color={tone === 'gold' ? C.gold : C.emerald} size={30} />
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
  const navigation = useNavigation<BottomTabNavigationProp<StudentTabParamList>>();
  const preview = MOBILE_RUNTIME_CONFIG.designPreviewEnabled ? STUDENT_HOME_PREVIEW : null;
  const previewTasks = preview?.tasks ?? [
    { id: 'review', title: 'مراجعة الحفظ', subtitle: 'نشاط مقترح', badge: 'ثبّت ما تعلمته', icon: 'book' as const, tone: 'gold' as const },
    { id: 'recitation', title: 'التسميع', subtitle: 'نشاط مقترح', badge: 'اختبر تلاوتك', icon: 'mic' as const, tone: 'mint' as const },
  ];

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <ImageBackground
          source={require('../../assets/illustrations/student/home/student-home-hero.webp')}
          style={styles.hero}
          imageStyle={styles.heroBackground}
          resizeMode="cover"
        >

          <View style={styles.topBar}>
            <BrandLogo surface="dark" orientation="horizontal" width={124} height={40} />
            <View style={styles.topActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="الإشعارات"
                onPress={() => Alert.alert('الإشعارات', 'خدمة الإشعارات غير مفعّلة في هذه النسخة.')}
                style={styles.notificationButton}
              >
                <Icon name="bell" color={C.white} size={28} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="حسابي"
                onPress={() => navigation.navigate('Profile')}
                style={styles.avatar}
              >
                <AppIcon name="user" color={C.deep} size={23} />
              </Pressable>
            </View>
          </View>

          <View style={styles.heroCopy}>
            {preview ? (
              <View style={styles.previewBadge}>
                <AppIcon name="sparkles" color="#F6D778" size={13} />
                <PreviewBuildStamp />
              </View>
            ) : null}
            <Text style={styles.greeting}>مرحبًا، {preview?.studentName ?? 'يا بطل'}!</Text>
            <Text style={styles.greetingSub}>خطوة جميلة أخرى في رحلتك مع القرآن</Text>
            <View style={styles.encouragement}>
              <Text style={styles.encouragementText}>كل آية تحفظها نورٌ لقلبك</Text>
              <AppIcon name="star" color="#F4D36B" size={19} />
            </View>
          </View>
        </ImageBackground>

        <View style={styles.metricsCard}>
          <Metric name="trophy" label="مرحلة مكتملة" value={preview ? String(preview.completedStages) : "—"} accent={C.gold} />
          <View style={styles.metricDivider} />
          <Metric name="calendar" label="مهام هذا الأسبوع" value={preview ? String(preview.weeklyTasks) : "—"} accent={C.emerald} />
          <View style={styles.metricDivider} />
          <View style={styles.progressMetric}>
            {preview ? (
              <ProgressRing progress={preview.progressPercent} label="إنجاز الطالب" size={58} strokeWidth={5} />
            ) : (
              <View style={styles.progressUnknown}><Text style={styles.progressUnknownText}>—</Text></View>
            )}
            <Text style={styles.metricLabel}>إنجازك</Text>
          </View>
        </View>

        <View style={styles.section}>
          <ImageBackground
            source={require('../../assets/illustrations/student/home/student-journey-landscape.jpg')}
            style={styles.journeyCard}
            imageStyle={styles.journeyImage}
            resizeMode="cover"
          >
            <View style={styles.journeyHeading}>
              <Text style={styles.journeyTitle}>رحلة الحفظ</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => navigation.navigate('Journey')}
                style={styles.journeyDetails}
              >
                <Text style={styles.journeyDetailsText}>عرض التفاصيل</Text>
                <Text style={styles.journeyDetailsArrow}>←</Text>
              </Pressable>
            </View>
            <View style={styles.pathArea}>
              
              <View style={[styles.pathNode, styles.pathNodeOne]}><AppIcon name="check" color={C.white} size={18} strokeWidth={3} /></View>
              <View style={[styles.pathNode, styles.pathNodeTwo]}><AppIcon name="check" color={C.white} size={18} strokeWidth={3} /></View>
              <View style={[styles.pathNode, styles.pathNodeThree]}><AppIcon name="star" color={C.white} size={22} fill={C.white} /></View>

            </View>
            <View style={styles.currentStagePill}>
              <Text style={styles.currentStageText}>{preview?.currentStage ?? "ابدأ رحلتك من الفاتحة"}</Text>
            </View>
          </ImageBackground>
        </View>

        <View style={styles.section}>
          <SectionHeading title="ماذا ستنجز اليوم؟" />
          <View style={styles.tasksRow}>
            {previewTasks.map((task) => (
              <TaskCard
                key={task.id}
                title={task.title}
                subtitle={task.subtitle}
                badge={task.badge}
                name={task.icon}
                tone={task.tone}
                onPress={() => navigation.navigate(task.id === 'recitation' ? 'Quran' : 'Journey')}
              />
            ))}
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="اكتشاف المواهب، شارك تلاوتك بعد مراجعة المعلم"
          onPress={() => navigation.navigate('TalentDiscovery')}
          style={({ pressed }) => [styles.talentCard, pressed && styles.pressed]}
        >
          <View style={styles.talentIcon}>
            <AppIcon name="sparkles" color="#A77B24" size={25} />
          </View>
          <View style={styles.talentCopy}>
            <Text style={styles.talentEyebrow}>مساحة جديدة للمبدعين</Text>
            <Text style={styles.talentTitle}>اكتشاف المواهب</Text>
            <Text style={styles.talentSubtitle}>شارك تلاوتك بعد اعتمادها من معلم مختص</Text>
          </View>
          <View style={styles.talentArrow}><Text style={styles.talentArrowText}>←</Text></View>
        </Pressable>

        <View style={styles.messageCard}>
          <View style={styles.messageIcon}>
            <Icon name="message" color={C.white} size={20} />
          </View>
          <View style={styles.messageCopy}>
            <Text style={styles.messageTitle}>رسالة من معلمك</Text>
            <Text style={styles.messageBody}>{preview?.teacherMessage ?? "لا توجد رسالة جديدة من معلمك حاليًا."}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="فتح التواصل مع المعلم"
            onPress={() => navigation.navigate('Communication')}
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
  heroBackground: {
    width: '100%',
    height: '100%',
  },
  topBar: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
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
  previewBadge: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, backgroundColor: '#FFFFFF20', borderWidth: 1, borderColor: '#FFFFFF35', marginBottom: 8 },
  previewBadgeText: { color: '#F6EED8', fontSize: 10, fontWeight: '800' },
  heroCopy: { alignItems: 'flex-end', marginTop: 28, zIndex: 2 },
  greeting: { color: C.white, fontSize: 26, fontWeight: '900', textAlign: 'right' },
  greetingSub: { color: '#E0F2EA', fontSize: 13, marginTop: 7, textAlign: 'right' },
  encouragement: { flexDirection: 'row-reverse', alignItems: 'center', gap: 7, marginTop: 8 },
  encouragementText: { color: '#D5EDE2', fontSize: 12 },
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
  progressUnknown: { width: 58, height: 58, borderRadius: 30, borderWidth: 5, borderColor: '#BFE4D5', alignItems: 'center', justifyContent: 'center' },
  progressUnknownText: { color: C.text, fontSize: 15, fontWeight: '900' },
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
  journeyHeading: { position: 'absolute', top: 16, left: 16, right: 16, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', zIndex: 2 },
  journeyTitle: { color: C.deep, fontSize: 19, fontWeight: '900' },
  journeyDetails: { flexDirection: 'row-reverse', alignItems: 'center', gap: 4, backgroundColor: '#E9F7F0', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8 },
  journeyDetailsText: { color: C.deep, fontSize: 11, fontWeight: '800' },
  journeyDetailsArrow: { color: C.emerald, fontSize: 14 },
  pathArea: { position: 'absolute', left: 14, right: 14, top: 76, height: 126 },
  pathNode: { position: 'absolute', width: 36, height: 36, borderRadius: 20, backgroundColor: C.emerald, borderWidth: 3, borderColor: '#E8FFF4', alignItems: 'center', justifyContent: 'center', elevation: 3 },
  pathNodeOne: { left: 16, top: 78 },
  pathNodeTwo: { left: 105, top: 49 },
  pathNodeThree: { left: 192, top: 17, backgroundColor: C.gold, width: 44, height: 44 },

  journeyImage: { borderRadius: 28 },
  currentStagePill: { position: 'absolute', left: 18, bottom: 17, backgroundColor: '#F5D15E', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9, zIndex: 3 },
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
  talentCard: {
    marginHorizontal: 16,
    marginTop: 18,
    minHeight: 92,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: '#EBDDB8',
    backgroundColor: '#FFFBF0',
    flexDirection: 'row-reverse',
    alignItems: 'center',
    padding: 13,
    gap: 11,
  },
  talentIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#FFF1C9', alignItems: 'center', justifyContent: 'center' },
  talentCopy: { flex: 1, alignItems: 'flex-end', gap: 4 },
  talentEyebrow: { color: '#A77B24', fontSize: 9, fontWeight: '900' },
  talentTitle: { color: C.deep, fontSize: 15, fontWeight: '900', textAlign: 'right' },
  talentSubtitle: { color: C.secondary, fontSize: 10, textAlign: 'right' },
  talentArrow: { width: 29, height: 29, borderRadius: 15, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  talentArrowText: { color: C.white, fontSize: 17, fontWeight: '900' },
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
