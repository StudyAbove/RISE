import { useContext, type ReactNode } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '../../../components/BackButton';
import { TabPageContext } from '../../navigation/TabPageContext';
import { styles } from './HelpToolLayout.styles';

// Space after the last thing on the page.
const BOTTOM_GAP = 16;

// The morning hills from the bottom of the Streak page.
const HILLS_IMAGE = require('../../../../assets/images/home/sky-morning.png');

type HelpToolLayoutProps = {
  title: string;
  subtitle: string;
  /** Shows the Streak page's morning hills along the bottom. */
  hills?: boolean;
  children?: ReactNode;
};

/**
 * The page shared by the tools in the help menu (#70): the back button, a
 * title and a short subtitle, as on the Figma "Help - Breath", "Help - Email"
 * and "Help - Office Hours" screens. Back returns to where Help was opened.
 */
export function HelpToolLayout({ title, subtitle, hills = false, children }: HelpToolLayoutProps) {
  const insets = useSafeAreaInsets();
  // Inside a tab, the tab bar already leaves room for the home indicator, so
  // only a small gap is needed after the content; on its own, add that room.
  const insideTab = useContext(TabPageContext);
  const bottomSpace = (insideTab ? 0 : insets.bottom) + BOTTOM_GAP;

  return (
    <View style={styles.screen}>
      {hills && (
        <Image source={HILLS_IMAGE} resizeMode="cover" style={styles.hills} accessibilityIgnoresInvertColors />
      )}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 4, paddingBottom: bottomSpace }]}
      >
        <View style={styles.backButtonContainer}>
          <BackButton />
        </View>

        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Text style={styles.subtitle}>{subtitle}</Text>

        {children}
      </ScrollView>
    </View>
  );
}
