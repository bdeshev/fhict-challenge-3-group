import React from 'react';
import type { SvgProps } from 'react-native-svg';
import HappyFace from '../../assets/faces/Face_Happy.svg';
import SadFace from '../../assets/faces/Face_Sad.svg';
import { terminal } from '../theme';

export type AmpFaceProps = Omit<SvgProps, 'width' | 'height' | 'fill'> & {
  variant?: 'happy' | 'sad';
  size?: number;
};

export function AmpFace({ variant = 'happy', size = 64, ...props }: AmpFaceProps) {
  const Face = variant === 'sad' ? SadFace : HappyFace;
  return <Face {...props} width={size} height={size} fill={terminal.colors.blue} />;
}
