import {StyleSheet, Text} from 'react-native';

export function PreviewBuildStamp() {
  if (!__DEV__) return null;

  return (
    <Text
      accessibilityLabel="Hifzroom native Android preview"
      testID="hifzroom-preview-build-stamp"
      style={styles.label}>
      NATIVE PREVIEW · ANDROID
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    color: '#D8EDE3',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
});
