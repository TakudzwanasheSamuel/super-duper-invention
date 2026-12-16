import React from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AppText, usePressScale } from '@/components/ui';
import type { NumpadKey } from '@/features/quick-add/amountEntry';

const ROWS: NumpadKey[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'back'],
];

export function Numpad({ onKey }: { onKey: (key: NumpadKey) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.grid} accessibilityLabel="Amount keypad">
      {ROWS.map((row, i) => (
        <View key={i} style={styles.row}>
          {row.map(k => (
            <Key key={k} k={k} onKey={onKey} />
          ))}
        </View>
      ))}
    </View>
  );
}

function Key({ k, onKey }: { k: NumpadKey; onKey: (key: NumpadKey) => void }) {
  const t = useTheme();
  const styles = useStyles();
  const press = usePressScale(0.9);
  const label = k === 'back' ? 'Delete' : k === '.' ? 'Decimal point' : k;

  return (
    <Animated.View style={[styles.keyWrap, press.style]}>
      <Pressable
        testID={`key-${k}`}
        accessibilityRole="keyboardkey"
        accessibilityLabel={label}
        accessibilityHint={k === 'back' ? 'Long press to clear' : undefined}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        onPress={() => {
          Haptics.selectionAsync();
          onKey(k);
        }}
        onLongPress={
          k === 'back'
            ? () => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                onKey('clear');
              }
            : undefined
        }
        style={({ pressed }) => [styles.key, pressed && { backgroundColor: t.colors.surfaceRaised }]}
      >
        {k === 'back' ? (
          <Ionicons name="backspace-outline" size={24} color={t.colors.text} />
        ) : (
          <AppText variant="title">{k}</AppText>
        )}
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles(t => ({
  grid: { gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  keyWrap: { flex: 1 },
  key: {
    height: 54,
    borderRadius: t.radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
