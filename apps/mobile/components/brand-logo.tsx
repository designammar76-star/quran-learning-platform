import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { HIFZROOM_LOGOS } from '../assets/brand/brandAssets';

export type BrandLogoSurface = 'light' | 'dark';
export type BrandLogoOrientation = 'horizontal' | 'vertical';

type BrandLogoProps = {
  /** Surface behind the logo, not the device appearance setting. */
  surface: BrandLogoSurface;
  orientation?: BrandLogoOrientation;
  width?: number;
  height?: number;
  style?: StyleProp<ImageStyle>;
};

export function BrandLogo({
  surface,
  orientation = 'horizontal',
  width = 148,
  height = 46,
  style,
}: BrandLogoProps) {
  const source = HIFZROOM_LOGOS[surface][orientation];

  return (
    <Image
      source={source}
      resizeMode="contain"
      accessible
      accessibilityRole="image"
      accessibilityLabel="شعار Hifzroom"
      style={[{ width, height }, style]}
    />
  );
}
