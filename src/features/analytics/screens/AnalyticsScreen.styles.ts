import { StyleSheet } from 'react-native';

// Same side and bottom spacing as Study Plan and List.
export const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    paddingBottom: 36,
  },
  // Assignments completed and study time, side by side like the Figma.
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
