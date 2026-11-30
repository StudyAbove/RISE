import Svg, { Path } from 'react-native-svg';

import HydrateIcon from '../../../../assets/icons/breaks/hydrate.svg';
import StretchIcon from '../../../../assets/icons/breaks/stretch.svg';
import WalkIcon from '../../../../assets/icons/breaks/walk.svg';
import type { BreakKind } from '../../../repositories/breakSessionsRepository';
import { colors } from '../../../theme/colors';

/** "trend-up-01" from Untitled UI Icons (MIT License), next to Total Breaks. */
export function TrendUpIcon({ size = 26 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M22 7L13.5657 15.4343C13.1697 15.8303 12.9717 16.0283 12.7434 16.1025C12.5426 16.1677 12.3263 16.1677 12.1255 16.1025C11.8972 16.0283 11.6992 15.8303 11.3032 15.4343L8.56569 12.6968C8.16967 12.3008 7.97167 12.1028 7.74334 12.0286C7.54249 11.9633 7.32612 11.9633 7.12527 12.0286C6.89694 12.1028 6.69894 12.3008 6.30292 12.6968L2 17M22 7H15M22 7V14"
        stroke={colors.deepOlive}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** "wind" from Feather Icons (MIT License), for Deep Breathing. */
function BreathingIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2"
        stroke={colors.deepOlive}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Each kind of break's icon, the same ones Take a Break uses. */
export function BreakKindIcon({ breakType }: { breakType: BreakKind }) {
  switch (breakType) {
    case 'breathing':
      return <BreathingIcon />;
    case 'walk':
      return <WalkIcon width={16} height={19} color={colors.deepOlive} />;
    case 'stretch':
      return <StretchIcon width={18} height={20} color={colors.deepOlive} />;
    case 'hydrate':
      return <HydrateIcon width={12} height={19} color={colors.deepOlive} />;
  }
}
