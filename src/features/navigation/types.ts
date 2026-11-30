import type { NavigatorScreenParams } from '@react-navigation/native';

/** Screens in the bottom tab navigator, in the order they appear in the nav bar. */
export type MainTabParamList = {
  Home: undefined;
  Calendar: undefined;
  Study: undefined;
  List: undefined;
  Analytics: undefined;
};

/** Top-level screens controlled by authentication and onboarding state. */
export type RootStackParamList = {
  Welcome: undefined;
  CreateAccount: undefined;
  CheckInbox: { email: string };
  Login: undefined;
  ConnectClasses: undefined;
  ConnectCalendar: undefined;
  OnboardingComplete: { calendarConnected: boolean };
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  Settings: undefined;
  AssignmentDetails: {
    assignmentId: string;
    selectTasks?: boolean;
  };
  // The tools in the "Feeling stuck?" help menu (#70).
  Breathing: undefined;
  ExtensionEmail: undefined;
  OfficeHours: undefined;
  /** One class's assignments due this week, opened from the Weekly Forecast (#61). */
  ClassWeek: { courseId: string; courseLabel: string };
  /** Streak details, opened from the streak indicator on Home (#7). */
  Streak: undefined;
  /** Mood trends, opened from the Mood trends card on Analytics (#52). */
  MoodTrends: undefined;
  FocusSession: {
    assignmentId: string;
    assignmentTitle: string;
    microtasks?: {
      id: string;
      title: string;
      estimatedMinutes: number;
    }[];
  };
  TakeABreak: { assignmentId?: string } | undefined;
  BreakSession: {
    breakId: string;
    assignmentId?: string;
  };
};

// Lets useNavigation() know the app's routes without passing a type each time.
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}