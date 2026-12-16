import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/theme';
import { AppText } from './AppText';

export type ToastTone = 'success' | 'info' | 'danger';

export type ToastOptions = {
  message: string;
  tone?: ToastTone;
  action?: { label: string; onPress: () => void };
  /** ms; defaults to 3200, or 5000 when there is an action. */
  duration?: number;
};

type ToastState = ToastOptions & { id: number };

const ToastContext = createContext<{ show: (o: ToastOptions) => void; hide: () => void }>({
  show: () => {},
  hide: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

const ICON: Record<ToastTone, keyof typeof Ionicons.glyphMap> = {
  success: 'checkmark-circle',
  info: 'information-circle',
  danger: 'alert-circle',
};

/**
 * Non-blocking confirmations (replaces `Alert.alert('Saved')`). One toast at
 * a time; a new one replaces the current one.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback((o: ToastOptions) => {
    if (timer.current) clearTimeout(timer.current);
    const tone = o.tone ?? 'success';
    Haptics.notificationAsync(
      tone === 'danger'
        ? Haptics.NotificationFeedbackType.Error
        : Haptics.NotificationFeedbackType.Success,
    );
    seq.current += 1;
    setToast({ ...o, tone, id: seq.current });
    timer.current = setTimeout(() => setToast(null), o.duration ?? (o.action ? 5000 : 3200));
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <ToastContext.Provider value={{ show, hide }}>
      {children}
      {toast ? <ToastView key={toast.id} toast={toast} onDismiss={hide} /> : null}
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const tone = toast.tone ?? 'success';
  const color = tone === 'danger' ? t.colors.danger : tone === 'info' ? t.colors.info : t.colors.success;

  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: insets.bottom + 96 }]}>
      <Animated.View entering={FadeInDown.springify().damping(16)} exiting={FadeOutDown} style={styles.toast}>
        <Pressable
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          onPress={onDismiss}
          style={styles.row}
        >
          <Ionicons name={ICON[tone]} size={20} color={color} />
          <AppText variant="bodyStrong" style={styles.message} numberOfLines={2}>
            {toast.message}
          </AppText>
          {toast.action ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={toast.action.label}
              hitSlop={10}
              onPress={() => {
                toast.action?.onPress();
                onDismiss();
              }}
            >
              <AppText variant="bodyStrong" tone="primary">
                {toast.action.label}
              </AppText>
            </Pressable>
          ) : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles(t => ({
  host: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    alignSelf: 'stretch',
    borderRadius: t.radius.lg,
    backgroundColor: t.isDark ? t.colors.surfaceRaised : t.colors.text,
    borderWidth: t.isDark ? 1 : 0,
    borderColor: t.colors.borderStrong,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14 },
  message: { flex: 1, color: t.isDark ? t.colors.text : t.colors.textInverse },
}));
