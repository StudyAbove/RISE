import { usePendingBreakSync } from '../../../hooks/usePendingBreakSync';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { AppTourController } from '../../appTour/AppTourController';
import { BottomNavBar } from '../components/BottomNavBar';
import { TabBarIcon } from '../components/TabBarIcon';
import { MAIN_TABS } from '../config/mainTabs';
import type { MainTabParamList } from '../types';
import { TAB_PAGE_STACKS } from './TabPageStacks';

const Tab = createBottomTabNavigator<MainTabParamList>();

/**
 * Each tab keeps its stack and mounted screen state during this app session.
 * The optional app tour remains available through the shared tab bar.
 */
export function MainTabNavigator() {
  usePendingBreakSync();
  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        popToTopOnBlur: false,
      }}
      tabBar={(props) => (
        <>
          <BottomNavBar {...props} />
          <AppTourController navigation={props.navigation} />
        </>
      )}
    >
      {MAIN_TABS.map(({ name, label, icon }) => (
        <Tab.Screen
          key={name}
          name={name}
          component={TAB_PAGE_STACKS.get(name)!}
          options={{
            tabBarLabel: label,
            tabBarButtonTestID: `nav-tab-${name}`,
            tabBarIcon: ({ focused, color }) => (
              <TabBarIcon icon={icon} focused={focused} color={color} />
            ),
          }}
        />
      ))}
    </Tab.Navigator>
  );
}