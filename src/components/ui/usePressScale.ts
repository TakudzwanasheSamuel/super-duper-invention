import { useCallback } from 'react';
import { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Motion } from '@/theme/tokens';

/**
 * Springy "squish" feedback for pressables. Spread `onPressIn`/`onPressOut`
 * onto a Pressable and apply `style` to an Animated.View.
 */
export function usePressScale(to = 0.96) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const onPressIn = useCallback(() => {
    scale.value = withSpring(to, Motion.spring);
  }, [scale, to]);
  const onPressOut = useCallback(() => {
    scale.value = withSpring(1, Motion.spring);
  }, [scale]);
  return { style, onPressIn, onPressOut };
}
