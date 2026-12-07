import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as NativeText,
  TextInput,
  View,
  type TextProps,
  type TextStyle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFonts } from '@expo-google-fonts/ibm-plex-sans-arabic/useFonts';
import { IBMPlexSansArabic_400Regular } from '@expo-google-fonts/ibm-plex-sans-arabic/400Regular';
import { IBMPlexSansArabic_500Medium } from '@expo-google-fonts/ibm-plex-sans-arabic/500Medium';
import { IBMPlexSansArabic_600SemiBold } from '@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold';
import { IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic/700Bold';
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock3,
  Footprints,
  GraduationCap,
  Heart,
  Home,
  LockKeyhole,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  UserRound,
  UsersRound,
} from 'lucide-react-native';
import {
  studentAgeProfiles,
  studentDesignTokens as tokens,
  type StudentAgeBand,
  type StudentAgeProfile,
} from './student-design-tokens';

type TabKey = 'home' | 'classrooms' | 'quran' | 'journey' | 'profile';
type IconComponent = typeof Home;

const tabs: { key: TabKey; label: string; Icon: IconComponent }[] = [
  { key: 'home', label: 'الرئيسية', Icon: Home },
  { key: 'classrooms', label: 'حلقاتي', Icon: UsersRound },
  { key: 'quran', label: 'القرآن', Icon: BookOpen },
  { key: 'journey', label: 'رحلتي', Icon: Footprints },
  { key: 'profile', label: 'حسابي', Icon: UserRound },
];

const surahs = [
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
  { number: 1, name: 'الفاتحة', state: 'available' as const },
  { number: 2, name: 'الناس', state: 'locked' as const },
  { number: 3, name: 'الفلق', state: 'locked' as const },
  { number: 4, name: 'الإخلاص', state: 'locked' as const },
  { number: 5, name: 'المسد', state: 'locked' as const },
];

const AgeDesignContext = createContext({ fontScale: 1, fontReady: false });

function Text({ style, ...props }: TextProps) {
  const { fontScale, fontReady } = useContext(AgeDesignContext);
  const flatStyle = StyleSheet.flatten(style) as TextStyle | undefined;
  const weight = Number(flatStyle?.fontWeight ?? 400);
  const fontFamily = !fontReady
    ? undefined
    : weight >= 700
      ? tokens.typography.bold
      : weight >= 600
        ? tokens.typography.semiBold
        : weight >= 500
          ? tokens.typography.medium
          : tokens.typography.regular;
  const fontSize =
    typeof flatStyle?.fontSize === 'number' ? flatStyle.fontSize * fontScale : undefined;

  return <NativeText {...props} style={[style, { fontFamily, fontSize }]} />;
}

function Surface({
  children,
  style,
  profile,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  profile: StudentAgeProfile;
}) {
  return (
    <View
      style={[
        styles.surface,
        { borderRadius: profile.cardRadius, padding: profile.cardPadding },
        style,
      ]}
    >
      {children}
    </View>
  );
}

function DemoNotice() {
  return (
    <View style={styles.demoNotice}>
      <View style={styles.demoNoticeIcon}>
        <ShieldCheck size={15} color={tokens.color.warningText} />
      </View>
      <Text style={styles.demoNoticeText}>
        معاينة تصميم فقط · البيانات والأسماء والتقدم افتراضية ولا تُحفظ.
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
      <View style={styles.sectionHeadingCopy}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {action ? <Text style={styles.sectionAction}>{action}</Text> : null}
    </View>
  );
}

function ProgressBar({ value, color = tokens.color.brand }: { value: number; color?: string }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: value }}
      style={styles.progressTrack}
    >
      <View style={[styles.progressFill, { width: value + '%', backgroundColor: color }]} />
    </View>
  );
}

function PageIntro({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return (
    <View style={styles.pageIntro}>
      <Text style={styles.pageEyebrow}>{eyebrow}</Text>
      <Text style={styles.pageTitle}>{title}</Text>
      <Text style={styles.pageSubtitle}>{subtitle}</Text>
    </View>
  );
}

function QuickAction({
  label,
  detail,
  tint,
  Icon,
  onPress,
  minHeight,
}: {
  label: string;
  detail: string;
  tint: string;
  Icon: IconComponent;
  onPress: () => void;
  minHeight: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.quickCard,
        { minHeight, opacity: pressed ? 0.88 : 1 },
      ]}
    >
      <View style={[styles.quickIcon, { backgroundColor: tint }]}>
        <Icon size={21} color={tokens.color.brandDark} />
      </View>
      <Text style={styles.quickLabel}>{label}</Text>
      <Text style={styles.quickDetail}>{detail}</Text>
      <ChevronLeft size={15} color={tokens.color.muted} style={styles.quickArrow} />
    </Pressable>
  );
}

function HomeTab({
  onNavigate,
  profile,
}: {
  onNavigate: (tab: TabKey) => void;
  profile: StudentAgeProfile;
}) {
  return (
    <View style={styles.tabContent}>
      <View style={styles.welcomeRow}>
        <View style={styles.welcomeCopy}>
          <Text style={styles.welcomeEyebrow}>أهلاً بك في رحلتك</Text>
          <Text style={styles.welcomeTitle}>خطوة صغيرة،{'\n'}وأثر يبقى</Text>
          <Text style={styles.welcomeSubtitle}>مساحتك للتعلّم والحفظ والمراجعة بهدوء.</Text>
        </View>
        <View style={styles.welcomeMark}>
          <View style={styles.welcomeMarkInner}>
            <BookOpen size={28} color={tokens.color.brandDeep} />
          </View>
          <View style={styles.welcomeSpark}><Sparkles size={14} color={tokens.color.brandDeep} /></View>
        </View>
      </View>

      <View style={[styles.heroCard, { borderRadius: profile.cardRadius + 5 }]}>
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}>
            <Sparkles size={13} color={tokens.color.sunshine} />
            <Text style={styles.heroBadgeText}>مسار اليوم</Text>
          </View>
          <Text style={styles.heroMeta}>رحلة الحفظ</Text>
        </View>
        <Text style={styles.heroTitle}>ابدأ من سورة الفاتحة</Text>
        <Text style={styles.heroDescription}>
          تعلّم على مهل، وراجع بثبات. كل مرحلة لها وقتها وخطوتها.
        </Text>
        <View style={styles.heroBottom}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onNavigate('journey')}
            style={({ pressed }) => [styles.heroButton, { minHeight: profile.minTouchTarget, opacity: pressed ? 0.86 : 1 }]}
          >
            <Text style={styles.heroButtonText}>تابع رحلتك</Text>
            <ArrowLeft size={17} color={tokens.color.brandDark} />
          </Pressable>
          <View style={styles.heroIllustration}>
            <View style={styles.archOuter} />
            <View style={styles.archInner} />
            <BookMarked size={29} color={tokens.color.sunshine} />
            {profile.decoration === 'expressive' ? <View style={styles.archStar}><Star size={11} color={tokens.color.sunshine} fill={tokens.color.sunshine} /></View> : null}
          </View>
        </View>
        {profile.decoration !== 'quiet' ? <View style={styles.heroOrbitOne} /> : null}
        {profile.decoration === 'expressive' ? <View style={styles.heroOrbitTwo} /> : null}
      </View>

      <View style={styles.sectionHeading}>
        <View style={styles.sectionHeadingCopy}>
          <Text style={styles.sectionTitle}>تقدّمك اليوم</Text>
          <Text style={styles.sectionSubtitle}>إنجازك الشخصي، دون مقارنة بأحد</Text>
        </View>
        <View style={styles.todayIcon}><Target size={18} color={tokens.color.brand} /></View>
      </View>
      <Surface profile={profile} style={styles.goalSurface}>
        <View style={styles.goalTopRow}>
          <View style={styles.goalSymbol}><BookOpen size={19} color={tokens.color.brand} /></View>
          <View style={styles.goalCopy}>
            <Text style={styles.cardTitle}>مراجعة سورة الفاتحة</Text>
            <Text style={styles.cardCaption}>هدف تدريبي · ١٠ دقائق</Text>
          </View>
          <Text style={styles.goalFraction}>٢ / ٣</Text>
        </View>
        <ProgressBar value={66} color={tokens.color.brand} />
        <View style={styles.goalFooter}>
          <Text style={styles.cardCaption}>متبقي خطوة واحدة</Text>
          <Text style={styles.goalPercent}>٦٦٪</Text>
        </View>
      </Surface>

      <SectionHeading title="مساحاتك" subtitle="انتقل مباشرة إلى ما تريد" />
      <View style={styles.quickGrid}>
        <QuickAction label="المصحف" detail="السور والقراءة" tint={tokens.color.skySoft} Icon={BookOpen} onPress={() => onNavigate('quran')} minHeight={profile.minTouchTarget + 60} />
        <QuickAction label="رحلة الحفظ" detail="١١٤ مرحلة" tint={tokens.color.lavenderSoft} Icon={Footprints} onPress={() => onNavigate('journey')} minHeight={profile.minTouchTarget + 60} />
        <QuickAction label="حلقاتي" detail="معلمك ومجموعتك" tint={tokens.color.coralSoft} Icon={UsersRound} onPress={() => onNavigate('classrooms')} minHeight={profile.minTouchTarget + 60} />
        <QuickAction label="ملفي" detail="إعداداتك" tint={tokens.color.sunshineSoft} Icon={UserRound} onPress={() => onNavigate('profile')} minHeight={profile.minTouchTarget + 60} />
      </View>

      <Surface profile={profile} style={styles.classroomSurface}>
        <View style={styles.classroomHeading}>
          <View style={styles.classroomGlyph}><GraduationCap size={21} color={tokens.color.brand} /></View>
          <View style={styles.goalCopy}>
            <Text style={styles.cardTitle}>حلقتك الحالية</Text>
            <Text style={styles.cardCaption}>مساحة للتعلّم مع المعلم</Text>
          </View>
          <View style={styles.demoPill}><View style={styles.demoPillDot} /><Text style={styles.demoPillText}>تجريبية</Text></View>
        </View>
        <Text style={styles.classroomName}>حلقة النور</Text>
        <View style={styles.classroomFooter}>
          <View style={styles.classroomMeta}><UsersRound size={14} color={tokens.color.muted} /><Text style={styles.cardCaption}>حلقة جماعية</Text></View>
          <Pressable accessibilityRole="button" onPress={() => onNavigate('classrooms')} style={styles.inlineAction}>
            <Text style={styles.inlineActionText}>عرض الحلقة</Text>
            <ChevronLeft size={15} color={tokens.color.brand} />
          </Pressable>
        </View>
      </Surface>

      <View style={styles.encouragement}>
        <View style={styles.encouragementIcon}><Heart size={19} color="#B86D5B" /></View>
        <View style={styles.goalCopy}>
          <Text style={styles.encouragementTitle}>خذ وقتك، فالثبات أجمل من الاستعجال</Text>
          <Text style={styles.cardCaption}>رسالة تشجيعية تظهر لك أنت فقط.</Text>
        </View>
      </View>
    </View>
  );
}

function ClassroomsTab({ profile }: { profile: StudentAgeProfile }) {
  return (
    <View style={styles.tabContent}>
      <PageIntro eyebrow="مجتمع التعلّم" title="حلقاتك" subtitle="تعلّم مع معلمك، وتابع دروسك في مساحة منظمة وآمنة." />
      <Surface profile={profile} style={styles.classroomFeature}>
        <View style={styles.featureTopLine}>
          <View style={styles.featureIcon}><GraduationCap size={24} color={tokens.color.brandDeep} /></View>
          <View style={styles.demoPill}><View style={styles.demoPillDot} /><Text style={styles.demoPillText}>نموذج توضيحي</Text></View>
        </View>
        <Text style={styles.featureTitle}>حلقة النور</Text>
        <Text style={styles.cardCaption}>حلقة جماعية لتعلّم التلاوة والحفظ والمراجعة.</Text>
        <View style={styles.featureDivider} />
        <View style={styles.detailLine}><UserRound size={16} color={tokens.color.muted} /><Text style={styles.detailText}>المعلم: حساب تعليمي تجريبي</Text></View>
        <View style={styles.detailLine}><UsersRound size={16} color={tokens.color.muted} /><Text style={styles.detailText}>مجموعة طلاب افتراضية</Text></View>
        <View style={styles.detailLine}><Clock3 size={16} color={tokens.color.muted} /><Text style={styles.detailText}>الأحد والثلاثاء · موعد افتراضي</Text></View>
      </Surface>
      <SectionHeading title="التواصل داخل الحلقة" subtitle="تُفتح القنوات بعد اعتماد العضوية" />
      <Surface profile={profile} style={styles.safeCommunication}>
        <View style={styles.communicationIcon}><MessageCircle size={23} color={tokens.color.brand} /></View>
        <Text style={styles.communicationTitle}>تواصل واضح وآمن</Text>
        <Text style={styles.communicationText}>
          الرسائل الجماعية والخاصة ترتبط بعضوية الغرفة والعلاقة التعليمية المعتمدة. لا توجد محادثات فعلية في هذه المعاينة.
        </Text>
        <View style={styles.securityLine}><ShieldCheck size={15} color={tokens.color.success} /><Text style={styles.securityText}>صلاحيات التواصل يحددها الخادم</Text></View>
      </Surface>
      <View style={styles.infoPanel}>
        <Text style={styles.infoTitle}>كيف تنضم إلى حلقة؟</Text>
        <Text style={styles.infoText}>تصل إليك دعوة أو ترسل طلب انضمام، ثم يعتمد المعلم العضوية قبل إظهار محتوى الغرفة.</Text>
      </View>
    </View>
  );
}

function QuranTab({
  search,
  onSearch,
  profile,
}: {
  search: string;
  onSearch: (value: string) => void;
  profile: StudentAgeProfile;
}) {
  const filtered = useMemo(() => {
    const query = search.trim();
    if (!query) return surahs;
    return surahs.filter((item) => item.name.includes(query) || String(item.number).includes(query));
  }, [search]);

  return (
    <View style={styles.tabContent}>
      <PageIntro eyebrow="القرآن الكريم" title="المصحف" subtitle="اعثر على السورة التي تريدها. سيُربط النص القرآني بعد اعتماد مصدره." />
      <View style={styles.searchBox}>
        <Search size={19} color={tokens.color.muted} />
        <TextInput
          accessibilityLabel="البحث عن سورة"
          onChangeText={onSearch}
          placeholder="ابحث باسم السورة أو رقمها"
          placeholderTextColor={tokens.color.muted}
          returnKeyType="search"
          style={styles.searchInput}
          value={search}
        />
      </View>
      <View style={styles.infoPanel}>
        <BookOpen size={18} color={tokens.color.brand} />
        <Text style={styles.infoText}>قائمة تعريفية تجريبية فقط؛ لا تعرض آيات أو نصاً قرآنياً قبل اعتماد المصدر والرسم والخط.</Text>
      </View>
      <Surface profile={profile} style={styles.surahList}>
        <View style={styles.surahListHeader}>
          <Text style={styles.surahListTitle}>سور مختارة</Text>
          <Text style={styles.cardCaption}>{filtered.length} نتائج</Text>
        </View>
        {filtered.map((surah, index) => (
          <View key={surah.number} style={[styles.surahRow, index === filtered.length - 1 && styles.surahLastRow]}>
            <View style={styles.surahNumber}><Text style={styles.surahNumberText}>{surah.number}</Text></View>
            <View style={styles.goalCopy}>
              <Text style={styles.surahName}>{surah.name}</Text>
              <Text style={styles.cardCaption}>{surah.verses} آيات · {surah.type}</Text>
            </View>
            <BookOpen size={18} color={tokens.color.brand} />
          </View>
        ))}
        {filtered.length === 0 ? (
          <View style={styles.emptyState}>
            <Search size={23} color={tokens.color.muted} />
            <Text style={styles.emptyTitle}>لم نعثر على السورة</Text>
            <Text style={styles.cardCaption}>جرّب كتابة الاسم أو الرقم بطريقة أخرى.</Text>
          </View>
        ) : null}
      </Surface>
    </View>
  );
}

function JourneyTab({ profile }: { profile: StudentAgeProfile }) {
  return (
    <View style={styles.tabContent}>
      <PageIntro eyebrow="مسارك الشخصي" title="رحلة الحفظ" subtitle="١١٤ مرحلة تبدأ بالفاتحة، وتتقدم فيها خطوة بعد خطوة." />
      <View style={[styles.journeyHero, { borderRadius: profile.cardRadius + 4 }]}>
        <View style={styles.journeyHeroTop}>
          <View style={styles.journeyIcon}><Footprints size={23} color={tokens.color.brandDeep} /></View>
          <View style={styles.journeyCount}><Text style={styles.journeyCountNumber}>٠١</Text><Text style={styles.journeyCountLabel}>من ١١٤</Text></View>
        </View>
        <Text style={styles.journeyTitle}>محطتك الأولى: الفاتحة</Text>
        <Text style={styles.journeySubtitle}>ابدأ بما تستطيع، ويعتمد معلمك انتقالك إلى المرحلة التالية.</Text>
        <ProgressBar value={1} color={tokens.color.sunshine} />
        <Text style={styles.journeyFootnote}>التقدم هنا توضيحي فقط</Text>
        <View style={styles.journeyDecor} />
      </View>
      <SectionHeading title="المحطات الأولى" subtitle="المراحل التالية تفتح بعد المراجعة والاعتماد" />
      <Surface profile={profile} style={styles.stageList}>
        {stages.map((stage, index) => {
          const available = stage.state === 'available';
          return (
            <View key={stage.number} style={styles.stageRow}>
              <View style={[styles.stageNumber, available && styles.stageNumberAvailable]}>
                {available ? <Check size={16} color="#FFFFFF" /> : <Text style={styles.stageNumberText}>{stage.number.toLocaleString('ar')}</Text>}
              </View>
              <View style={styles.goalCopy}>
                <Text style={styles.stageName}>سورة {stage.name}</Text>
                <Text style={styles.cardCaption}>{available ? 'يمكنك البدء بهذه المرحلة' : 'تُفتح بعد اعتماد المرحلة السابقة'}</Text>
              </View>
              {available ? (
                <View style={styles.availablePill}><Text style={styles.availableText}>متاحة</Text></View>
              ) : (
                <View style={styles.lockedPill}><LockKeyhole size={13} color={tokens.color.muted} /><Text style={styles.lockedText}>مقفلة</Text></View>
              )}
            </View>
          );
        })}
      </Surface>
      <View style={styles.infoPanel}>
        <ShieldCheck size={18} color={tokens.color.brand} />
        <Text style={styles.infoText}>اعتماد الانتقال إلى المرحلة التالية قرار تعليمي يصدر من المعلم المخوّل والخادم، وليس من الطالب وحده.</Text>
      </View>
    </View>
  );
}

function AgeModeSelector({
  value,
  onChange,
}: {
  value: StudentAgeBand;
  onChange: (next: StudentAgeBand) => void;
}) {
  const options: { key: StudentAgeBand; label: string; range: string }[] = [
    { key: 'junior', label: 'الصغير', range: '٦–٩' },
    { key: 'explorer', label: 'المستكشف', range: '١٠–١٣' },
    { key: 'advanced', label: 'المتقدم', range: '١٤–١٨' },
  ];
  return (
    <View style={styles.ageSelector}>
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.key)}
            style={[styles.ageOption, selected && styles.ageOptionSelected]}
          >
            <Text style={[styles.ageOptionRange, selected && styles.ageOptionTextSelected]}>{option.range}</Text>
            <Text style={[styles.ageOptionLabel, selected && styles.ageOptionTextSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ProfileTab({
  ageBand,
  onAgeBandChange,
  profile,
}: {
  ageBand: StudentAgeBand;
  onAgeBandChange: (next: StudentAgeBand) => void;
  profile: StudentAgeProfile;
}) {
  return (
    <View style={styles.tabContent}>
      <PageIntro eyebrow="مساحتك الخاصة" title="حسابي" subtitle="ملف تجريبي وإعدادات عرض تساعدنا على اختبار التوجه البصري." />
      <Surface profile={profile} style={styles.profileHero}>
        <View style={styles.profileAvatar}><UserRound size={31} color={tokens.color.brandDeep} /></View>
        <Text style={styles.profileName}>ملف طالب تجريبي</Text>
        <Text style={styles.cardCaption}>ليست هوية مستخدم حقيقي</Text>
        <View style={styles.profileTag}><ShieldCheck size={14} color={tokens.color.brand} /><Text style={styles.profileTagText}>بيانات افتراضية</Text></View>
      </Surface>
      <Surface profile={profile}>
        <SectionHeading title="معاينة الفئات العمرية" subtitle="بدّل النمط لترى اختلاف كثافة الواجهة" />
        <AgeModeSelector value={ageBand} onChange={onAgeBandChange} />
        <Text style={styles.ageExplanation}>
          {ageBand === 'junior'
            ? 'عناصر أكبر، مساحات أوسع، وإشارات مرئية أوضح.'
            : ageBand === 'explorer'
              ? 'توازن بين المرح والاستقلالية والتحديات.'
              : 'واجهة أهدأ، زخارف أقل، وتركيز أكبر على الأهداف.'}
        </Text>
      </Surface>
      <Surface profile={profile}>
        <SectionHeading title="ملخص التعلّم" />
        <ProfileRow label="الفئة المعروضة" value={profile.range + ' سنة'} />
        <ProfileRow label="الحلقة" value="حلقة النور · تجريبية" />
        <ProfileRow label="رحلة الحفظ" value="عرض توضيحي" />
      </Surface>
      <Surface profile={profile}>
        <SectionHeading title="الخصوصية والحماية" />
        <View style={styles.detailLine}><ShieldCheck size={17} color={tokens.color.success} /><Text style={styles.detailText}>لا توجد بيانات شخصية أو تسجيلات صوتية حقيقية.</Text></View>
        <View style={styles.detailLine}><LockKeyhole size={17} color={tokens.color.success} /><Text style={styles.detailText}>الحسابات والموافقات والصلاحيات يديرها خادم المنصة.</Text></View>
      </Surface>
    </View>
  );
}

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.profileRow}>
      <Text style={styles.profileValue}>{value}</Text>
      <Text style={styles.profileLabel}>{label}</Text>
    </View>
  );
}

export default function StudentPreviewScreen() {
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [search, setSearch] = useState('');
  const [ageBand, setAgeBand] = useState<StudentAgeBand>('explorer');
  const profile = studentAgeProfiles[ageBand];
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_600SemiBold,
    IBMPlexSansArabic_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator color={tokens.color.brand} size="large" />
        <Text style={styles.loadingText}>نجهّز مساحة التعلّم…</Text>
      </SafeAreaView>
    );
  }

  return (
    <AgeDesignContext.Provider value={{ fontScale: profile.fontScale, fontReady: fontsLoaded }}>
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <View style={styles.header}>
        <View style={styles.headerBrand}>
          <View style={styles.brandMark}><BookOpen size={20} color="#FFFFFF" /></View>
          <View>
            <Text style={styles.brandName}>رِحاب القرآن</Text>
            <Text style={styles.brandSubtitle}>منصة تعلّم وتلاوة</Text>
          </View>
        </View>
        <View style={styles.previewStatus}>
          <View style={styles.previewStatusDot} />
          <Text style={styles.previewStatusText}>معاينة</Text>
        </View>
      </View>
      <DemoNotice />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'home' ? <HomeTab onNavigate={setActiveTab} profile={profile} /> : null}
        {activeTab === 'classrooms' ? <ClassroomsTab profile={profile} /> : null}
        {activeTab === 'quran' ? <QuranTab search={search} onSearch={setSearch} profile={profile} /> : null}
        {activeTab === 'journey' ? <JourneyTab profile={profile} /> : null}
        {activeTab === 'profile' ? <ProfileTab ageBand={ageBand} onAgeBandChange={setAgeBand} profile={profile} /> : null}
      </ScrollView>
      <View style={styles.bottomNav}>
        {tabs.map(({ key, label, Icon }) => {
          const selected = activeTab === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={label}
              onPress={() => setActiveTab(key)}
              style={[styles.navItem, { minHeight: profile.minTouchTarget }]}
            >
              <View style={[styles.navIconWrap, selected && styles.navIconWrapSelected]}>
                <Icon size={19} color={selected ? '#FFFFFF' : tokens.color.muted} />
              </View>
              <Text style={[styles.navLabel, selected && styles.navLabelSelected]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
    </AgeDesignContext.Provider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: tokens.color.canvas },
  loadingScreen: { flex: 1, backgroundColor: tokens.color.canvas, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: tokens.color.muted, fontSize: 13 },
  header: { minHeight: 64, paddingHorizontal: 19, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerBrand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 41, height: 41, borderRadius: 15, backgroundColor: tokens.color.brandDeep, alignItems: 'center', justifyContent: 'center' },
  brandName: { color: tokens.color.text, fontSize: 16, fontWeight: '700', textAlign: 'right' },
  brandSubtitle: { color: tokens.color.muted, fontSize: 10, textAlign: 'right', marginTop: 1 },
  previewStatus: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: tokens.color.sunshineSoft, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 7 },
  previewStatusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: tokens.color.warning },
  previewStatusText: { color: tokens.color.warningText, fontSize: 11, fontWeight: '700' },
  demoNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: tokens.color.warningSoft, borderRadius: 13, borderWidth: 1, borderColor: '#F0DDA8' },
  demoNoticeIcon: { width: 25, height: 25, borderRadius: 9, backgroundColor: '#F8E5B7', alignItems: 'center', justifyContent: 'center' },
  demoNoticeText: { flex: 1, color: tokens.color.warningText, lineHeight: 17, textAlign: 'right', fontWeight: '600' },
  scrollContent: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 22 },
  tabContent: { gap: 17 },
  welcomeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 6 },
  welcomeCopy: { flex: 1, gap: 4 },
  welcomeEyebrow: { color: tokens.color.brand, fontWeight: '700', textAlign: 'right' },
  welcomeTitle: { color: tokens.color.brandDark, fontWeight: '700', lineHeight: 1.34 * 25, textAlign: 'right' },
  welcomeSubtitle: { color: tokens.color.muted, fontSize: 12, lineHeight: 19, textAlign: 'right' },
  welcomeMark: { width: 91, height: 91, borderRadius: 31, backgroundColor: tokens.color.sunshineSoft, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '4deg' }] },
  welcomeMarkInner: { width: 65, height: 65, borderRadius: 24, backgroundColor: '#F8E5A2', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-4deg' }] },
  welcomeSpark: { position: 'absolute', top: 7, left: 8, width: 24, height: 24, borderRadius: 9, backgroundColor: tokens.color.coralSoft, alignItems: 'center', justifyContent: 'center' },
  heroCard: { overflow: 'hidden', position: 'relative', backgroundColor: tokens.color.brandDeep, padding: 19, gap: 10 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.13)', borderRadius: 18, paddingHorizontal: 10, paddingVertical: 6 },
  heroBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  heroMeta: { color: '#C9E3D7', fontSize: 10, fontWeight: '600' },
  heroTitle: { color: '#FFFFFF', fontWeight: '700', textAlign: 'right', lineHeight: 34 },
  heroDescription: { color: '#D8E9E0', fontSize: 12, lineHeight: 20, textAlign: 'right', maxWidth: '92%' },
  heroBottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 5 },
  heroButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: tokens.color.sunshine, paddingHorizontal: 15, borderRadius: 14 },
  heroButtonText: { color: tokens.color.brandDark, fontSize: 12, fontWeight: '700' },
  heroIllustration: { width: 88, height: 83, alignItems: 'center', justifyContent: 'center' },
  archOuter: { position: 'absolute', width: 64, height: 76, borderTopLeftRadius: 34, borderTopRightRadius: 34, borderWidth: 1.5, borderColor: 'rgba(247,214,91,0.45)', bottom: 0 },
  archInner: { position: 'absolute', width: 48, height: 60, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: 'rgba(247,214,91,0.28)', bottom: 0 },
  archStar: { position: 'absolute', top: 1, right: 6 },
  heroOrbitOne: { position: 'absolute', width: 170, height: 170, borderRadius: 90, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', right: -110, top: -95 },
  heroOrbitTwo: { position: 'absolute', width: 125, height: 125, borderRadius: 70, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)', right: -83, top: -69 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  sectionHeadingCopy: { flex: 1, gap: 3 },
  sectionTitle: { color: tokens.color.text, fontSize: 15, fontWeight: '700', textAlign: 'right' },
  sectionSubtitle: { color: tokens.color.muted, fontSize: 10, lineHeight: 16, textAlign: 'right' },
  sectionAction: { color: tokens.color.brand, fontSize: 11, fontWeight: '700' },
  todayIcon: { width: 36, height: 36, borderRadius: 13, backgroundColor: tokens.color.brandSoft, alignItems: 'center', justifyContent: 'center' },
  surface: { backgroundColor: tokens.color.surface, borderWidth: 1, borderColor: tokens.color.border, gap: 13 },
  goalSurface: { gap: 12 },
  goalTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  goalSymbol: { width: 42, height: 42, borderRadius: 14, backgroundColor: tokens.color.brandSoft, alignItems: 'center', justifyContent: 'center' },
  goalCopy: { flex: 1, gap: 3 },
  cardTitle: { color: tokens.color.text, fontSize: 13, fontWeight: '700', textAlign: 'right' },
  cardCaption: { color: tokens.color.muted, fontSize: 10, lineHeight: 17, textAlign: 'right' },
  goalFraction: { color: tokens.color.brand, fontSize: 13, fontWeight: '700' },
  progressTrack: { height: 7, borderRadius: 9, overflow: 'hidden', backgroundColor: '#EEF1EB' },
  progressFill: { height: '100%', borderRadius: 9 },
  goalFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  goalPercent: { color: tokens.color.brand, fontSize: 10, fontWeight: '700' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickCard: { width: '48%', backgroundColor: tokens.color.surfaceWarm, borderRadius: 18, borderWidth: 1, borderColor: tokens.color.border, padding: 13, gap: 6 },
  quickIcon: { width: 39, height: 39, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  quickLabel: { color: tokens.color.text, fontSize: 13, fontWeight: '700', textAlign: 'right' },
  quickDetail: { color: tokens.color.muted, fontSize: 10, textAlign: 'right' },
  quickArrow: { position: 'absolute', left: 11, bottom: 13 },
  classroomSurface: { gap: 12 },
  classroomHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  classroomGlyph: { width: 42, height: 42, borderRadius: 14, backgroundColor: tokens.color.skySoft, alignItems: 'center', justifyContent: 'center' },
  demoPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: tokens.color.sunshineSoft, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 6 },
  demoPillDot: { width: 6, height: 6, borderRadius: 4, backgroundColor: tokens.color.warning },
  demoPillText: { color: tokens.color.warningText, fontSize: 9, fontWeight: '700' },
  classroomName: { color: tokens.color.brandDark, fontSize: 18, fontWeight: '700', textAlign: 'right' },
  classroomFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  classroomMeta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  inlineAction: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 38 },
  inlineActionText: { color: tokens.color.brand, fontSize: 11, fontWeight: '700' },
  encouragement: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: tokens.color.coralSoft, borderRadius: 18, padding: 14 },
  encouragementIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#FFE0D7', alignItems: 'center', justifyContent: 'center' },
  encouragementTitle: { color: tokens.color.text, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  pageIntro: { gap: 5, paddingVertical: 6 },
  pageEyebrow: { color: tokens.color.brand, fontSize: 11, fontWeight: '700', textAlign: 'right' },
  pageTitle: { color: tokens.color.brandDark, fontSize: 25, fontWeight: '700', textAlign: 'right' },
  pageSubtitle: { color: tokens.color.muted, fontSize: 12, lineHeight: 20, textAlign: 'right' },
  classroomFeature: { gap: 14, backgroundColor: tokens.color.surfaceWarm },
  featureTopLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  featureIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: tokens.color.brandSoft, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { color: tokens.color.brandDark, fontSize: 21, fontWeight: '700', textAlign: 'right' },
  featureDivider: { height: 1, backgroundColor: tokens.color.border, marginVertical: 2 },
  detailLine: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  detailText: { flex: 1, color: tokens.color.muted, fontSize: 11, lineHeight: 19, textAlign: 'right' },
  safeCommunication: { alignItems: 'center', gap: 9, backgroundColor: tokens.color.surfaceWarm },
  communicationIcon: { width: 48, height: 48, borderRadius: 17, backgroundColor: tokens.color.skySoft, alignItems: 'center', justifyContent: 'center' },
  communicationTitle: { color: tokens.color.text, fontSize: 14, fontWeight: '700' },
  communicationText: { color: tokens.color.muted, fontSize: 11, lineHeight: 20, textAlign: 'center' },
  securityLine: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: tokens.color.brandSoft, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 7 },
  securityText: { color: tokens.color.brandDeep, fontSize: 10, fontWeight: '700' },
  infoPanel: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, backgroundColor: tokens.color.brandSoft, borderRadius: 16, borderWidth: 1, borderColor: '#D8EADF', padding: 14 },
  infoTitle: { color: tokens.color.text, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  infoText: { flex: 1, color: '#52665B', fontSize: 11, lineHeight: 19, textAlign: 'right' },
  searchBox: { minHeight: 51, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderColor: tokens.color.border, borderRadius: 16, backgroundColor: tokens.color.surface, paddingHorizontal: 13 },
  searchInput: { flex: 1, color: tokens.color.text, textAlign: 'right', fontSize: 13, paddingVertical: 10 },
  surahList: { gap: 0 },
  surahListHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8 },
  surahListTitle: { color: tokens.color.text, fontSize: 14, fontWeight: '700' },
  surahRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: 1, borderBottomColor: '#EFF2EF' },
  surahLastRow: { borderBottomWidth: 0 },
  surahNumber: { width: 36, height: 36, borderRadius: 13, backgroundColor: tokens.color.brandSoft, alignItems: 'center', justifyContent: 'center' },
  surahNumberText: { color: tokens.color.brandDeep, fontSize: 11, fontWeight: '700' },
  surahName: { color: tokens.color.text, fontSize: 14, fontWeight: '700', textAlign: 'right' },
  emptyState: { alignItems: 'center', gap: 9, paddingVertical: 24 },
  emptyTitle: { color: tokens.color.text, fontSize: 14, fontWeight: '700' },
  journeyHero: { overflow: 'hidden', position: 'relative', backgroundColor: tokens.color.brandDeep, padding: 19, gap: 11 },
  journeyHeroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  journeyIcon: { width: 48, height: 48, borderRadius: 17, backgroundColor: tokens.color.sunshine, alignItems: 'center', justifyContent: 'center' },
  journeyCount: { alignItems: 'flex-end', gap: 0 },
  journeyCountNumber: { color: tokens.color.sunshine, fontSize: 25, fontWeight: '700' },
  journeyCountLabel: { color: '#D5E7DE', fontSize: 10 },
  journeyTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '700', textAlign: 'right' },
  journeySubtitle: { color: '#D5E7DE', fontSize: 11, lineHeight: 19, textAlign: 'right' },
  journeyFootnote: { color: '#D5E7DE', fontSize: 9, textAlign: 'right' },
  journeyDecor: { position: 'absolute', width: 140, height: 140, borderRadius: 80, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', right: -96, bottom: -95 },
  stageList: { gap: 0 },
  stageRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: '#EFF2EF' },
  stageNumber: { width: 37, height: 37, borderRadius: 14, backgroundColor: '#F1F3F1', alignItems: 'center', justifyContent: 'center' },
  stageNumberAvailable: { backgroundColor: tokens.color.brand },
  stageNumberText: { color: tokens.color.muted, fontSize: 11, fontWeight: '700' },
  stageName: { color: tokens.color.text, fontSize: 13, fontWeight: '700', textAlign: 'right' },
  availablePill: { backgroundColor: tokens.color.brandSoft, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20 },
  availableText: { color: tokens.color.brandDeep, fontSize: 9, fontWeight: '700' },
  lockedPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F2F3F2', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 18 },
  lockedText: { color: tokens.color.muted, fontSize: 9, fontWeight: '600' },
  profileHero: { alignItems: 'center', gap: 8, backgroundColor: tokens.color.surfaceWarm },
  profileAvatar: { width: 70, height: 70, borderRadius: 25, backgroundColor: tokens.color.sunshineSoft, alignItems: 'center', justifyContent: 'center' },
  profileName: { color: tokens.color.brandDark, fontSize: 17, fontWeight: '700' },
  profileTag: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: tokens.color.brandSoft, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 },
  profileTagText: { color: tokens.color.brandDeep, fontSize: 10, fontWeight: '700' },
  ageSelector: { flexDirection: 'row', gap: 7 },
  ageOption: { flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: tokens.color.canvas, borderWidth: 1, borderColor: tokens.color.border, borderRadius: 14, paddingVertical: 8 },
  ageOptionSelected: { backgroundColor: tokens.color.brandDeep, borderColor: tokens.color.brandDeep },
  ageOptionRange: { color: tokens.color.muted, fontSize: 11, fontWeight: '700' },
  ageOptionLabel: { color: tokens.color.text, fontSize: 9, fontWeight: '600' },
  ageOptionTextSelected: { color: '#FFFFFF' },
  ageExplanation: { color: tokens.color.muted, fontSize: 10, lineHeight: 18, textAlign: 'right' },
  profileRow: { minHeight: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#EFF2EF', gap: 10 },
  profileLabel: { color: tokens.color.muted, fontSize: 10, textAlign: 'right' },
  profileValue: { color: tokens.color.text, fontSize: 11, fontWeight: '600', textAlign: 'left', flex: 1 },
  bottomNav: { minHeight: 69, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: tokens.color.surface, borderTopWidth: 1, borderTopColor: tokens.color.border, paddingHorizontal: 5, paddingTop: 5 },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 5 },
  navIconWrap: { width: 37, height: 29, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  navIconWrapSelected: { backgroundColor: tokens.color.brandDeep },
  navLabel: { color: tokens.color.muted, fontSize: 9, fontWeight: '500' },
  navLabelSelected: { color: tokens.color.brandDeep, fontWeight: '700' },
});
