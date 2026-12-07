export type StudentAgeBand = 'junior' | 'explorer' | 'advanced';

export type StudentAgeProfile = {
  label: string;
  range: string;
  fontScale: number;
  cardRadius: number;
  cardPadding: number;
  minTouchTarget: number;
  decoration: 'expressive' | 'balanced' | 'quiet';
};

export const studentAgeProfiles: Record<StudentAgeBand, StudentAgeProfile> = {
  junior: { label: 'الصغير', range: '٦–٩', fontScale: 1.12, cardRadius: 26, cardPadding: 19, minTouchTarget: 54, decoration: 'expressive' },
  explorer: { label: 'المستكشف', range: '١٠–١٣', fontScale: 1, cardRadius: 22, cardPadding: 16, minTouchTarget: 48, decoration: 'balanced' },
  advanced: { label: 'المتقدم', range: '١٤–١٨', fontScale: 0.96, cardRadius: 18, cardPadding: 15, minTouchTarget: 44, decoration: 'quiet' },
};

export const mobileDesignTokens = {
  color: {
    brand: '#168B68',
    brandDeep: '#0F513D',
    brandDark: '#123B30',
    brandSoft: '#E5F3EC',
    sunshine: '#F7D65B',
    sunshineSoft: '#FFF4CF',
    coral: '#FF8A70',
    coralSoft: '#FFF0E9',
    sky: '#73BDEB',
    skySoft: '#E8F4FB',
    lavender: '#A995E9',
    lavenderSoft: '#F0EBFB',
    canvas: '#FFF8E9',
    surface: '#FFFFFF',
    surfaceWarm: '#FFFCF4',
    text: '#25352F',
    muted: '#77847D',
    inputPlaceholder: '#929C96',
    secondaryText: '#52635A',
    secondaryMuted: '#66776D',
    meta: '#8A958F',
    border: '#E8EDE8',
    borderSoft: '#E5ECE7',
    fieldBorder: '#DCE9E0',
    brandBorder: '#BFDCCB',
    surfaceSoft: '#F7FBF8',
    brandTint: '#F5F9F6',
    successSoft: '#F0F8F3',
    success: '#259B69',
    warning: '#E6A23C',
    warningAccent: '#D69A35',
    warningDeep: '#89601F',
    warningText: '#755B20',
    warningSoft: '#FFF2D3',
    status: '#9B6A24',
    danger: '#D94D4D',
    error: '#B5413B',
    dangerAccent: '#C84D4D',
  },
  space: { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, section: 28 },
  radius: { sm: 12, md: 16, lg: 22, xl: 28, pill: 999, card: 20 },
  touchTarget: { junior: 54, explorer: 48, advanced: 44, universal: 54 },
  typography: {
    regular: 'IBMPlexSansArabic_400Regular',
    medium: 'IBMPlexSansArabic_500Medium',
    semiBold: 'IBMPlexSansArabic_600SemiBold',
    bold: 'IBMPlexSansArabic_700Bold',
  },
} as const;
