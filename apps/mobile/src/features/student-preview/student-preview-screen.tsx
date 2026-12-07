import { useMemo, useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BookMarked,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  Clock3,
  Flame,
  Home,
  LockKeyhole,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  UserRound,
  UsersRound,
  Footprints,
} from 'lucide-react-native';

type TabKey = 'home' | 'classrooms' | 'quran' | 'journey' | 'profile';

const palette = {
  emerald: '#168B68',
  emeraldDark: '#126B50',
  emeraldSoft: '#E5F3EC',
  sunshine: '#F7D65B',
  coral: '#FF8A70',
  sky: '#73BDEB',
  lavender: '#A995E9',
  cream: '#FFF8E9',
  white: '#FFFFFF',
  text: '#25352F',
  muted: '#77847D',
  border: '#E8EDE8',
  pale: '#FCFDFB',
  warning: '#FFF2D3',
  warningText: '#755B20',
};

const tabs: { key: TabKey; label: string; Icon: typeof Home }[] = [
  { key: 'home', label: 'الرئيسية', Icon: Home },
  { key: 'classrooms', label: 'حلقاتي', Icon: UsersRound },
  { key: 'quran', label: 'القرآن', Icon: BookOpen },
  { key: 'journey', label: 'رحلتي', Icon: Footprints },
  { key: 'profile', label: 'حسابي', Icon: UserRound },
];

const tabTitles: Record<TabKey, string> = {
  home: 'مساحة التعلّم',
  classrooms: 'حلقاتي',
  quran: 'المصحف',
  journey: 'رحلة الحفظ',
  profile: 'ملف الطالب',
};

const demoSurahs = [
  { number: 1, name: 'الفاتحة', verses: 7, type: 'مكية' },
  { number: 114, name: 'الناس', verses: 6, type: 'مكية' },
  { number: 113, name: 'الفلق', verses: 5, type: 'مكية' },
  { number: 112, name: 'الإخلاص', verses: 4, type: 'مكية' },
  { number: 111, name: 'المسد', verses: 5, type: 'مكية' },
  { number: 110, name: 'النصر', verses: 3, type: 'مدنية' },
  { number: 109, name: 'الكافرون', verses: 6, type: 'مكية' },
  { number: 108, name: 'الكوثر', verses: 3, type: 'مكية' },
  { number: 107, name: 'الماعون', verses: 7, type: 'مكية' },
  { number: 106, name: 'قريش', verses: 4, type: 'مكية' },
];

const stages = [
  { number: 1, name: 'الفاتحة', status: 'متاحة', current: true },
  { number: 2, name: 'الناس', status: 'مقفلة', current: false },
  { number: 3, name: 'الفلق', status: 'مقفلة', current: false },
  { number: 4, name: 'الإخلاص', status: 'مقفلة', current: false },
  { number: 5, name: 'المسد', status: 'مقفلة', current: false },
];

function DemoNotice() {
  return (
    <View style={styles.demoNotice}>
      <View style={styles.demoIcon}>
        <ShieldCheck size={16} color={palette.warningText} />
      </View>
      <Text style={styles.demoNoticeText}>
        وضع معاينة — جميع الأسماء والأنشطة والتقدّم هنا بيانات وهمية لا تُحفظ.
      </Text>
    </View>
  );
}

function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: string;
}) {
  return (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionHeadingText}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {action ? <Text style={styles.sectionAction}>{action}</Text> : null}
    </View>
  );
}

function ProgressBar({ value, color = palette.emerald }: { value: number; color?: string }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: value }}
      style={styles.progressTrack}
    >
      <View style={[styles.progressFill, { width: `${value}%`, backgroundColor: color }]} />
    </View>
  );
}

function HomeTab({ onNavigate }: { onNavigate: (tab: TabKey) => void }) {
  return (
    <View style={styles.tabContent}>
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroBadge}>
            <Sparkles size={13} color={palette.sunshine} />
            <Text style={styles.heroBadgeText}>رحلة مباركة</Text>
          </View>
          <View style={styles.avatar}>
            <UserRound size={23} color={palette.emeraldDark} />
          </View>
        </View>
        <Text style={styles.heroEyebrow}>أهلاً بك في رحلتك</Text>
        <Text style={styles.heroTitle}>كل آية تحفظها،{ '\n' }خطوة تقرّبك من هدفك</Text>
        <Text style={styles.heroDescription}>
          تعلّم بهدوء، وراجع باستمرار، واجعل لكل يوم ورداً صغيراً.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => onNavigate('journey')}
          style={styles.heroButton}
        >
          <Text style={styles.heroButtonText}>تابع رحلة الحفظ</Text>
          <ChevronLeft size={17} color={palette.emeraldDark} />
        </Pressable>
        <View style={styles.heroDecorOne} />
        <View style={styles.heroDecorTwo} />
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: '#FFF3D1' }]}>
            <Flame size={18} color="#B57A12" />
          </View>
          <Text style={styles.statValue}>٣ أيام</Text>
          <Text style={styles.statLabel}>استمرارية تجريبية</Text>
        </View>
        <View style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: '#E5F3EC' }]}>
            <BookMarked size={18} color={palette.emerald} />
          </View>
          <Text style={styles.statValue}>سورة واحدة</Text>
          <Text style={styles.statLabel}>في مسار المعاينة</Text>
        </View>
      </View>

      <View style={styles.card}>
        <SectionHeading title="هدف اليوم" subtitle="خطوة صغيرة تكفي اليوم" />
        <View style={styles.goalRow}>
          <View style={styles.goalIcon}>
            <Target size={21} color={palette.emerald} />
          </View>
          <View style={styles.goalText}>
            <Text style={styles.cardTitle}>مراجعة سورة الفاتحة</Text>
            <Text style={styles.mutedText}>محاولة تدريبية · ١٠ دقائق</Text>
          </View>
          <Text style={styles.goalCount}>٢ / ٣</Text>
        </View>
        <ProgressBar value={66} />
        <Text style={styles.progressHint}>تقدّم توضيحي فقط، وليس سجلاً حقيقياً.</Text>
      </View>

      <SectionHeading title="الوصول السريع" subtitle="كل ما تحتاجه في مكان واحد" />
      <View style={styles.quickGrid}>
        <QuickAction
          label="افتح المصحف"
          detail="تصفح السور"
          tint="#E4F2FA"
          Icon={BookOpen}
          onPress={() => onNavigate('quran')}
        />
        <QuickAction
          label="رحلة الحفظ"
          detail="١١٤ مرحلة"
          tint="#F0EAFB"
          Icon={Footprints}
          onPress={() => onNavigate('journey')}
        />
        <QuickAction
          label="حلقاتي"
          detail="تعلّم مع معلمك"
          tint="#FFF0E9"
          Icon={UsersRound}
          onPress={() => onNavigate('classrooms')}
        />
        <QuickAction
          label="ملفي"
          detail="إعدادات الطالب"
          tint="#FFF5D9"
          Icon={UserRound}
          onPress={() => onNavigate('profile')}
        />
      </View>

      <View style={styles.card}>
        <SectionHeading title="حلقتك الحالية" action="تفاصيل" />
        <View style={styles.classroomRow}>
          <View style={styles.classroomMark}>
            <UsersRound size={21} color={palette.emerald} />
          </View>
          <View style={styles.goalText}>
            <Text style={styles.cardTitle}>حلقة النور</Text>
            <Text style={styles.mutedText}>معلم تجريبي · حلقة جماعية</Text>
          </View>
          <View style={styles.activePill}><Text style={styles.activePillText}>نشطة تجريبياً</Text></View>
        </View>
        <Pressable onPress={() => onNavigate('classrooms')} style={styles.textAction}>
          <Text style={styles.textActionText}>عرض الحلقات</Text>
          <ChevronLeft size={16} color={palette.emerald} />
        </Pressable>
      </View>

      <View style={styles.taskCard}>
        <View style={styles.taskIcon}><CalendarDays size={19} color="#9B6710" /></View>
        <View style={styles.goalText}>
          <Text style={styles.taskEyebrow}>مهمة مقترحة</Text>
          <Text style={styles.cardTitle}>استمع إلى تلاوتك وراجع بهدوء</Text>
          <Text style={styles.mutedText}>موعد افتراضي · اليوم</Text>
        </View>
      </View>
    </View>
  );
}

function QuickAction({
  label,
  detail,
  tint,
  Icon,
  onPress,
}: {
  label: string;
  detail: string;
  tint: string;
  Icon: typeof BookOpen;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.quickCard}>
      <View style={[styles.quickIcon, { backgroundColor: tint }]}>
        <Icon size={20} color={palette.text} />
      </View>
      <Text style={styles.quickLabel}>{label}</Text>
      <Text style={styles.quickDetail}>{detail}</Text>
    </Pressable>
  );
}

function ClassroomsTab() {
  return (
    <View style={styles.tabContent}>
      <View style={styles.pageIntro}>
        <Text style={styles.pageTitle}>مساحة تعلّمك مع الآخرين</Text>
        <Text style={styles.pageSubtitle}>الحلقات التي تنضم إليها ومتابعة الدروس والمهام.</Text>
      </View>
      <View style={styles.card}>
        <View style={styles.classroomBanner}>
          <UsersRound size={25} color={palette.emerald} />
          <View style={styles.activePill}><Text style={styles.activePillText}>نموذج تجريبي</Text></View>
        </View>
        <Text style={styles.classroomTitle}>حلقة النور</Text>
        <Text style={styles.mutedText}>حلقة جماعية لتعلّم التلاوة والحفظ والمراجعة.</Text>
        <View style={styles.detailDivider} />
        <View style={styles.detailLine}>
          <UserRound size={16} color={palette.muted} />
          <Text style={styles.detailText}>المعلم: حساب تعليمي تجريبي</Text>
        </View>
        <View style={styles.detailLine}>
          <UsersRound size={16} color={palette.muted} />
          <Text style={styles.detailText}>مجموعة طلاب افتراضية</Text>
        </View>
        <View style={styles.detailLine}>
          <Clock3 size={16} color={palette.muted} />
          <Text style={styles.detailText}>موعد افتراضي: الأحد والثلاثاء</Text>
        </View>
      </View>
      <View style={styles.card}>
        <SectionHeading title="مساحة التواصل" subtitle="تظهر الرسائل بعد اعتماد العضوية الفعلية" />
        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}><ShieldCheck size={23} color={palette.emerald} /></View>
          <Text style={styles.emptyTitle}>تواصل آمن ومنظّم</Text>
          <Text style={styles.emptyText}>
            الرسائل الجماعية والخاصة ستعمل وفق عضوية الغرفة والعلاقة التعليمية المعتمدة، وليست متاحة في وضع المعاينة.
          </Text>
        </View>
      </View>
      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>كيف تنضم إلى حلقة؟</Text>
        <Text style={styles.infoText}>يُرسل الطالب طلب انضمام أو يستخدم دعوة صالحة، ثم يعتمد المعلم العضوية قبل إظهار محتوى الغرفة.</Text>
      </View>
    </View>
  );
}

function QuranTab({
  search,
  onSearch,
}: {
  search: string;
  onSearch: (value: string) => void;
}) {
  const filteredSurahs = useMemo(() => {
    const normalized = search.trim();
    if (!normalized) return demoSurahs;
    return demoSurahs.filter((surah) =>
      surah.name.includes(normalized) || String(surah.number).includes(normalized),
    );
  }, [search]);

  return (
    <View style={styles.tabContent}>
      <View style={styles.pageIntro}>
        <Text style={styles.pageTitle}>المصحف الشريف</Text>
        <Text style={styles.pageSubtitle}>ابحث عن السورة واستعد لقراءتها من المصدر المعتمد.</Text>
      </View>
      <View style={styles.searchBox}>
        <Search size={19} color={palette.muted} />
        <TextInput
          accessibilityLabel="البحث عن سورة"
          onChangeText={onSearch}
          placeholder="ابحث باسم السورة أو رقمها"
          placeholderTextColor="#9AA69F"
          returnKeyType="search"
          style={styles.searchInput}
          value={search}
        />
      </View>
      <View style={styles.infoCard}>
        <BookOpen size={19} color={palette.emerald} />
        <Text style={styles.infoText}>
          هذه قائمة تعريفية تجريبية للسور فقط. لا تحتوي هذه المعاينة على آيات قرآنية أو نص مصحف؛ سيُربط مصدر موثوق ومدقّق قبل عرض النص.
        </Text>
      </View>
      <View style={styles.surahList}>
        {filteredSurahs.map((surah) => (
          <View key={surah.number} style={styles.surahRow}>
            <View style={styles.surahNumber}><Text style={styles.surahNumberText}>{surah.number}</Text></View>
            <View style={styles.goalText}>
              <Text style={styles.surahName}>{surah.name}</Text>
              <Text style={styles.mutedText}>{surah.verses} آيات · {surah.type}</Text>
            </View>
            <BookOpen size={18} color={palette.emerald} />
          </View>
        ))}
        {filteredSurahs.length === 0 ? (
          <View style={styles.emptyState}>
            <Search size={24} color={palette.muted} />
            <Text style={styles.emptyTitle}>لا توجد نتيجة</Text>
            <Text style={styles.emptyText}>جرّب كتابة اسم السورة أو رقمها.</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function JourneyTab() {
  return (
    <View style={styles.tabContent}>
      <View style={styles.pageIntro}>
        <Text style={styles.pageTitle}>رحلتك في حفظ القرآن</Text>
        <Text style={styles.pageSubtitle}>١١٤ مرحلة مرتّبة وفق مسار الحفظ المعتمد في المشروع.</Text>
      </View>
      <View style={styles.journeyHero}>
        <View style={styles.journeyHeroIcon}><Footprints size={24} color={palette.emeraldDark} /></View>
        <Text style={styles.journeyHeroTitle}>ابدأ من الفاتحة</Text>
        <Text style={styles.journeyHeroText}>تفتح المرحلة التالية بعد الاختبار ومراجعة المعلم واعتماده.</Text>
        <ProgressBar value={4} color={palette.sunshine} />
        <Text style={styles.journeyProgress}>١ من ١١٤ مرحلة — تمثيل بصري فقط</Text>
      </View>
      <SectionHeading title="المراحل الأولى" subtitle="المتاح الآن في هذا النموذج مرحلة واحدة" />
      <View style={styles.stageList}>
        {stages.map((stage, index) => (
          <View key={stage.number} style={styles.stageRow}>
            <View style={[styles.stageNumber, stage.current && styles.stageNumberCurrent]}>
              <Text style={[styles.stageNumberText, stage.current && styles.stageNumberTextCurrent]}>{stage.number}</Text>
            </View>
            <View style={styles.goalText}>
              <Text style={styles.stageName}>سورة {stage.name}</Text>
              <Text style={styles.mutedText}>{stage.current ? 'يمكن البدء بها في النموذج' : 'تُفتح بعد اعتماد المرحلة السابقة'}</Text>
            </View>
            {stage.current ? (
              <View style={styles.availablePill}>
                <CheckCircle2 size={14} color={palette.emerald} />
                <Text style={styles.availableText}>متاحة</Text>
              </View>
            ) : (
              <View style={styles.lockedPill}>
                <LockKeyhole size={14} color={palette.muted} />
                <Text style={styles.lockedText}>مقفلة</Text>
              </View>
            )}
            {index < stages.length - 1 ? <View style={styles.stageConnector} /> : null}
          </View>
        ))}
      </View>
      <View style={styles.infoCard}>
        <ShieldCheck size={18} color={palette.emerald} />
        <Text style={styles.infoText}>لا يستطيع الطالب فتح مرحلة أو اعتمادها بنفسه. قرار التقدّم يصدر من الخادم بعد مراجعة معلم مخوّل.</Text>
      </View>
    </View>
  );
}

function ProfileTab() {
  return (
    <View style={styles.tabContent}>
      <View style={styles.profileHero}>
        <View style={styles.profileAvatar}><UserRound size={31} color={palette.emerald} /></View>
        <Text style={styles.profileName}>ملف طالب تجريبي</Text>
        <Text style={styles.mutedText}>هذه ليست هوية مستخدم حقيقي</Text>
        <View style={styles.profileBadge}><ShieldCheck size={14} color={palette.emerald} /><Text style={styles.profileBadgeText}>بيانات افتراضية</Text></View>
      </View>
      <View style={styles.card}>
        <SectionHeading title="ملخص التعلّم" />
        <ProfileRow label="الفئة العمرية" value="غير محددة في المعاينة" />
        <ProfileRow label="الحلقة" value="حلقة النور (تجريبية)" />
        <ProfileRow label="رحلة الحفظ" value="عرض تجريبي فقط" />
      </View>
      <View style={styles.card}>
        <SectionHeading title="الخصوصية والحماية" />
        <View style={styles.detailLine}>
          <ShieldCheck size={18} color={palette.emerald} />
          <Text style={styles.detailText}>لا توجد بيانات شخصية أو تسجيلات صوتية حقيقية في هذه الشاشة.</Text>
        </View>
        <View style={styles.detailLine}>
          <LockKeyhole size={18} color={palette.emerald} />
          <Text style={styles.detailText}>إدارة الحساب والموافقات والصلاحيات ستكون من خلال خادم المنصة.</Text>
        </View>
      </View>
    </View>
  );
}

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.profileRow}>
      <Text style={styles.profileRowValue}>{value}</Text>
      <Text style={styles.profileRowLabel}>{label}</Text>
    </View>
  );
}

export default function StudentPreviewScreen() {
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [search, setSearch] = useState('');

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <View style={styles.header}>
        <View style={styles.headerBrand}>
          <View style={styles.brandMark}><BookOpen size={19} color={palette.white} /></View>
          <View>
            <Text style={styles.brandName}>رِحاب القرآن</Text>
            <Text style={styles.brandSubtitle}>منصة تعلّم وتلاوة</Text>
          </View>
        </View>
        <View style={styles.headerStatus}>
          <View style={styles.statusDot} />
          <Text style={styles.headerStatusText}>تجريبي</Text>
        </View>
      </View>
      <DemoNotice />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'home' ? <HomeTab onNavigate={setActiveTab} /> : null}
        {activeTab === 'classrooms' ? <ClassroomsTab /> : null}
        {activeTab === 'quran' ? <QuranTab search={search} onSearch={setSearch} /> : null}
        {activeTab === 'journey' ? <JourneyTab /> : null}
        {activeTab === 'profile' ? <ProfileTab /> : null}
      </ScrollView>
      <View style={styles.bottomNav}>
        {tabs.map(({ key, label, Icon }) => {
          const selected = activeTab === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setActiveTab(key)}
              style={styles.navItem}
            >
              <View style={[styles.navIconWrap, selected && styles.navIconWrapSelected]}>
                <Icon size={19} color={selected ? palette.emerald : palette.muted} />
              </View>
              <Text style={[styles.navLabel, selected && styles.navLabelSelected]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.cream },
  header: { minHeight: 62, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerBrand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 38, height: 38, borderRadius: 13, backgroundColor: palette.emerald, alignItems: 'center', justifyContent: 'center' },
  brandName: { color: palette.text, fontSize: 16, fontWeight: '900', textAlign: 'right' },
  brandSubtitle: { color: palette.muted, fontSize: 10, textAlign: 'right', marginTop: 2 },
  headerStatus: { flexDirection: 'row', gap: 6, alignItems: 'center', borderRadius: 20, backgroundColor: '#F3EEDF', paddingHorizontal: 10, paddingVertical: 7 },
  statusDot: { width: 7, height: 7, borderRadius: 5, backgroundColor: palette.coral },
  headerStatusText: { color: palette.warningText, fontSize: 11, fontWeight: '800' },
  demoNotice: { flexDirection: 'row', alignItems: 'center', gap: 9, marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: palette.warning, borderRadius: 13, borderWidth: 1, borderColor: '#F0DDA8' },
  demoIcon: { width: 24, height: 24, borderRadius: 8, backgroundColor: '#F8E5B7', alignItems: 'center', justifyContent: 'center' },
  demoNoticeText: { flex: 1, color: palette.warningText, fontSize: 11, lineHeight: 17, textAlign: 'right', fontWeight: '600' },
  scrollContent: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 20 },
  tabContent: { gap: 15 },
  heroCard: { overflow: 'hidden', position: 'relative', backgroundColor: palette.emerald, borderRadius: 25, padding: 20, gap: 9 },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  heroBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  avatar: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#D7EFE2', alignItems: 'center', justifyContent: 'center' },
  heroEyebrow: { color: '#D7EFE2', fontSize: 13, fontWeight: '700', textAlign: 'right', marginTop: 4 },
  heroTitle: { color: '#FFFFFF', fontSize: 25, lineHeight: 37, fontWeight: '900', textAlign: 'right' },
  heroDescription: { color: '#E1F1E8', fontSize: 12, lineHeight: 20, textAlign: 'right', maxWidth: '92%' },
  heroButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: palette.sunshine, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 13, marginTop: 7 },
  heroButtonText: { color: palette.emeraldDark, fontWeight: '900', fontSize: 12 },
  heroDecorOne: { position: 'absolute', width: 125, height: 125, borderRadius: 70, borderWidth: 1, borderColor: 'rgba(255,255,255,0.11)', right: -58, bottom: -73 },
  heroDecorTwo: { position: 'absolute', width: 85, height: 85, borderRadius: 50, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', right: -38, bottom: -52 },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, backgroundColor: palette.white, borderRadius: 18, borderWidth: 1, borderColor: palette.border, padding: 13, gap: 5 },
  statIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 3 },
  statValue: { color: palette.text, fontSize: 15, fontWeight: '900', textAlign: 'right' },
  statLabel: { color: palette.muted, fontSize: 10, textAlign: 'right' },
  card: { backgroundColor: palette.white, borderRadius: 20, padding: 16, gap: 13, borderWidth: 1, borderColor: palette.border },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionHeadingText: { flex: 1, gap: 3 },
  sectionTitle: { color: palette.text, fontSize: 16, fontWeight: '900', textAlign: 'right' },
  sectionSubtitle: { color: palette.muted, fontSize: 11, textAlign: 'right' },
  sectionAction: { color: palette.emerald, fontSize: 11, fontWeight: '800' },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  goalIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: palette.emeraldSoft, alignItems: 'center', justifyContent: 'center' },
  goalText: { flex: 1, gap: 4 },
  cardTitle: { color: palette.text, fontSize: 13, fontWeight: '800', textAlign: 'right' },
  mutedText: { color: palette.muted, fontSize: 11, lineHeight: 18, textAlign: 'right' },
  goalCount: { color: palette.emerald, fontSize: 12, fontWeight: '900' },
  progressTrack: { height: 7, borderRadius: 8, overflow: 'hidden', backgroundColor: '#E9EEE9' },
  progressFill: { height: '100%', borderRadius: 8 },
  progressHint: { color: palette.muted, fontSize: 10, textAlign: 'right' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickCard: { width: '48%', minHeight: 112, backgroundColor: palette.white, borderRadius: 18, borderWidth: 1, borderColor: palette.border, padding: 13, gap: 6 },
  quickIcon: { width: 37, height: 37, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  quickLabel: { color: palette.text, fontSize: 13, fontWeight: '800', textAlign: 'right' },
  quickDetail: { color: palette.muted, fontSize: 10, textAlign: 'right' },
  classroomRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  classroomMark: { width: 42, height: 42, borderRadius: 14, backgroundColor: palette.emeraldSoft, alignItems: 'center', justifyContent: 'center' },
  activePill: { backgroundColor: '#E8F4EB', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 20 },
  activePillText: { color: palette.emeraldDark, fontSize: 9, fontWeight: '800' },
  textAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 3, paddingTop: 3 },
  textActionText: { color: palette.emerald, fontSize: 11, fontWeight: '800' },
  taskCard: { flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 18, padding: 15, backgroundColor: '#FFF7E3', borderWidth: 1, borderColor: '#F3E5BE' },
  taskIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: '#FFEAB0', alignItems: 'center', justifyContent: 'center' },
  taskEyebrow: { color: '#9B6710', fontSize: 10, fontWeight: '800', textAlign: 'right' },
  pageIntro: { gap: 5, paddingVertical: 5 },
  pageTitle: { color: palette.text, fontSize: 23, lineHeight: 33, fontWeight: '900', textAlign: 'right' },
  pageSubtitle: { color: palette.muted, fontSize: 12, lineHeight: 20, textAlign: 'right' },
  classroomBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  classroomTitle: { color: palette.text, fontSize: 20, fontWeight: '900', textAlign: 'right' },
  detailDivider: { height: 1, backgroundColor: palette.border },
  detailLine: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  detailText: { flex: 1, color: palette.muted, fontSize: 12, lineHeight: 20, textAlign: 'right' },
  emptyState: { alignItems: 'center', gap: 8, paddingVertical: 18 },
  emptyIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: palette.emeraldSoft, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: palette.text, fontSize: 14, fontWeight: '900', textAlign: 'center' },
  emptyText: { color: palette.muted, fontSize: 11, lineHeight: 19, textAlign: 'center' },
  infoCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, borderRadius: 16, padding: 14, backgroundColor: '#F0F7F2', borderWidth: 1, borderColor: '#DDECE1' },
  infoTitle: { color: palette.text, fontSize: 13, fontWeight: '900', textAlign: 'right' },
  infoText: { flex: 1, color: '#52665B', fontSize: 11, lineHeight: 19, textAlign: 'right' },
  searchBox: { minHeight: 49, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderColor: palette.border, borderRadius: 15, backgroundColor: palette.white, paddingHorizontal: 13 },
  searchInput: { flex: 1, color: palette.text, textAlign: 'right', fontSize: 13, paddingVertical: 10 },
  surahList: { backgroundColor: palette.white, borderRadius: 20, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 14 },
  surahRow: { minHeight: 69, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1, borderBottomColor: '#EFF2EF' },
  surahNumber: { width: 35, height: 35, borderRadius: 12, backgroundColor: palette.emeraldSoft, alignItems: 'center', justifyContent: 'center' },
  surahNumberText: { color: palette.emeraldDark, fontSize: 11, fontWeight: '900' },
  surahName: { color: palette.text, fontSize: 14, fontWeight: '900', textAlign: 'right' },
  journeyHero: { backgroundColor: '#E7F3E9', borderRadius: 22, padding: 18, alignItems: 'flex-end', gap: 10 },
  journeyHeroIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#D1EBDD', alignItems: 'center', justifyContent: 'center' },
  journeyHeroTitle: { color: palette.text, fontSize: 18, fontWeight: '900', textAlign: 'right' },
  journeyHeroText: { color: '#52665B', fontSize: 11, lineHeight: 19, textAlign: 'right' },
  journeyProgress: { color: '#52665B', fontSize: 10, textAlign: 'right' },
  stageList: { backgroundColor: palette.white, borderRadius: 20, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 15, paddingVertical: 5 },
  stageRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 10, position: 'relative' },
  stageNumber: { width: 37, height: 37, borderRadius: 14, backgroundColor: '#F1F3F1', alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  stageNumberCurrent: { backgroundColor: palette.emerald },
  stageNumberText: { color: palette.muted, fontSize: 12, fontWeight: '900' },
  stageNumberTextCurrent: { color: palette.white },
  stageName: { color: palette.text, fontSize: 13, fontWeight: '900', textAlign: 'right' },
  stageConnector: { position: 'absolute', right: 18, top: 55, width: 1, height: 26, backgroundColor: '#DDE5DE' },
  availablePill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: palette.emeraldSoft, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 18 },
  availableText: { color: palette.emeraldDark, fontSize: 9, fontWeight: '900' },
  lockedPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F2F3F2', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 18 },
  lockedText: { color: palette.muted, fontSize: 9, fontWeight: '800' },
  profileHero: { alignItems: 'center', backgroundColor: palette.white, borderRadius: 22, borderWidth: 1, borderColor: palette.border, padding: 22, gap: 8 },
  profileAvatar: { width: 68, height: 68, borderRadius: 23, backgroundColor: palette.emeraldSoft, alignItems: 'center', justifyContent: 'center' },
  profileName: { color: palette.text, fontSize: 18, fontWeight: '900' },
  profileBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: palette.emeraldSoft, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 6 },
  profileBadgeText: { color: palette.emeraldDark, fontSize: 10, fontWeight: '800' },
  profileRow: { minHeight: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#EFF2EF', gap: 10 },
  profileRowLabel: { color: palette.muted, fontSize: 11, textAlign: 'right' },
  profileRowValue: { color: palette.text, fontSize: 11, fontWeight: '700', textAlign: 'left', flex: 1 },
  bottomNav: { minHeight: 67, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: palette.white, borderTopWidth: 1, borderTopColor: palette.border, paddingHorizontal: 4, paddingBottom: 2 },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 5 },
  navIconWrap: { width: 33, height: 27, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  navIconWrapSelected: { backgroundColor: palette.emeraldSoft },
  navLabel: { color: palette.muted, fontSize: 9, fontWeight: '600' },
  navLabelSelected: { color: palette.emeraldDark, fontWeight: '900' },
});
