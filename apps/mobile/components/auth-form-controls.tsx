import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type KeyboardTypeOptions,
  type TextInputProps,
  View,
} from 'react-native';
import { authColors } from './auth-screen-frame';

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
};

export function AuthField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  keyboardType = 'default',
  autoCapitalize = 'none',
  autoComplete,
  textContentType,
}: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#A1B0A8"
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        textContentType={textContentType}
        selectionColor={authColors.emerald}
        style={styles.input}
        textAlign="right"
        writingDirection="rtl"
        autoCorrect={false}
      />
    </View>
  );
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  secondary?: boolean;
};

export function AuthButton({ title, onPress, loading = false, disabled = false, secondary = false }: ButtonProps) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary ? styles.secondaryButton : styles.primaryButton,
        inactive && styles.disabledButton,
        pressed && !inactive && styles.pressed,
      ]}>
      {loading ? (
        <ActivityIndicator color={secondary ? authColors.emerald : '#FFFFFF'} />
      ) : (
        <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function AuthNotice({ children, error = false }: React.PropsWithChildren<{ error?: boolean }>) {
  return (
    <View style={[styles.notice, error && styles.errorNotice]}>
      <Text style={[styles.noticeText, error && styles.errorText]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { color: authColors.text, fontSize: 12, fontWeight: '800', textAlign: 'right' },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: authColors.border,
    borderRadius: 14,
    backgroundColor: '#FBFDFC',
    paddingHorizontal: 14,
    color: authColors.text,
    fontSize: 14,
  },
  button: { minHeight: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryButton: { backgroundColor: authColors.emerald },
  secondaryButton: { backgroundColor: '#EEF6F2', borderWidth: 1, borderColor: '#D8E9E0' },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  secondaryText: { color: authColors.emerald },
  disabledButton: { opacity: 0.55 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  notice: { backgroundColor: '#EDF6F2', borderRadius: 13, padding: 12 },
  errorNotice: { backgroundColor: '#FFF1EF' },
  noticeText: { color: '#4C6E60', fontSize: 11, lineHeight: 18, textAlign: 'right' },
  errorText: { color: '#9B3D35' },
});
