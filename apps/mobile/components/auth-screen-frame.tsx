import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from './brand-logo';
import { AppIcon } from './app-icon';
import type { RootStackParamList } from '../navigation/types';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

type Props = React.PropsWithChildren<{
  title: string;
  subtitle: string;
  navigation?: NativeStackNavigationProp<RootStackParamList>;
  showBack?: boolean;
}>;

const C = {
  deep: '#064C40',
  emerald: '#087C68',
  text: '#173A32',
  muted: '#64756F',
  pale: '#F7FBF9',
  border: '#E2ECE7',
  white: '#FFFFFF',
};

export function AuthScreenFrame({ title, subtitle, navigation, showBack = true, children }: Props) {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        {showBack && navigation ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="العودة"
            onPress={() => navigation.goBack()}
            style={styles.backButton}>
            <AppIcon name="arrowLeft" color={C.white} size={20} />
          </Pressable>
        ) : <View style={styles.backSpacer} />}
        <BrandLogo surface="dark" orientation="horizontal" width={154} height={48} />
        <View style={styles.backSpacer} />
      </View>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.heading}>
          <Text style={styles.eyebrow}>HIFZROOM · QURAN LEARNING</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <View style={styles.card}>{children}</View>
        <Text style={styles.footer}>مساحتك لتعلّم القرآن</Text>
      </ScrollView>
    </View>
  );
}

export const authColors = C;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.pale },
  header: {
    minHeight: 84,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 10,
    backgroundColor: C.deep,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF1C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backSpacer: { width: 38, height: 38 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 28, paddingBottom: 28 },
  heading: { alignItems: 'flex-end', marginBottom: 20 },
  eyebrow: { color: C.emerald, fontSize: 9, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: C.text, fontSize: 25, fontWeight: '900', marginTop: 9, textAlign: 'right' },
  subtitle: { color: C.muted, fontSize: 12, lineHeight: 20, marginTop: 7, textAlign: 'right' },
  card: {
    backgroundColor: C.white,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: C.border,
    padding: 18,
    gap: 14,
    shadowColor: '#173F34',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  footer: { color: '#91A29A', fontSize: 10, textAlign: 'center', marginTop: 22 },
});
