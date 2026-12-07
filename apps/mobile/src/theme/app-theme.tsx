import { createContext, useContext, useMemo, type PropsWithChildren } from 'react';
import {
  StyleSheet,
  Text as NativeText,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { useFonts } from '@expo-google-fonts/ibm-plex-sans-arabic/useFonts';
import { IBMPlexSansArabic_400Regular } from '@expo-google-fonts/ibm-plex-sans-arabic/400Regular';
import { IBMPlexSansArabic_500Medium } from '@expo-google-fonts/ibm-plex-sans-arabic/500Medium';
import { IBMPlexSansArabic_600SemiBold } from '@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold';
import { IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic/700Bold';
import { studentAgeProfiles, type StudentAgeBand } from './design-tokens';

type ThemeContextValue = {
  fontReady: boolean;
  fontScale: number;
};

const defaultTheme: ThemeContextValue = {
  fontReady: false,
  fontScale: studentAgeProfiles.explorer.fontScale,
};

const AppThemeContext = createContext<ThemeContextValue>(defaultTheme);

export function AppThemeProvider({
  children,
  ageBand = 'explorer',
}: PropsWithChildren<{ ageBand?: StudentAgeBand }>) {
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_600SemiBold,
    IBMPlexSansArabic_700Bold,
  });
  const fontReady = fontsLoaded && !fontError;
  const fontScale = studentAgeProfiles[ageBand].fontScale;
  const value = useMemo(() => ({ fontReady, fontScale }), [fontReady, fontScale]);

  return (
    <AppThemeContext.Provider value={value}>
      {children}
    </AppThemeContext.Provider>
  );
}

function fontFamilyForWeight(weight: TextStyle['fontWeight']): string {
  const numericWeight = weight === 'bold'
    ? 700
    : weight === 'normal'
      ? 400
      : Number(weight ?? 400);

  if (numericWeight >= 700) return 'IBMPlexSansArabic_700Bold';
  if (numericWeight >= 600) return 'IBMPlexSansArabic_600SemiBold';
  if (numericWeight >= 500) return 'IBMPlexSansArabic_500Medium';
  return 'IBMPlexSansArabic_400Regular';
}

/**
 * Arabic UI text with a system-font fallback when font loading fails.
 * Quranic text must use its separately licensed Mushaf font, never this component.
 */
export function AppText({ style, ...props }: TextProps) {
  const theme = useContext(AppThemeContext);
  const flatStyle = StyleSheet.flatten(style) as TextStyle | undefined;
  const baseFontSize = flatStyle?.fontSize;
  const fontSize = typeof baseFontSize === 'number'
    ? baseFontSize * theme.fontScale
    : undefined;
  const fontFamily = theme.fontReady
    ? fontFamilyForWeight(flatStyle?.fontWeight)
    : undefined;

  return (
    <NativeText
      {...props}
      style={[
        style,
        fontFamily ? { fontFamily } : undefined,
        fontSize !== undefined ? { fontSize } : undefined,
      ]}
    />
  );
}
