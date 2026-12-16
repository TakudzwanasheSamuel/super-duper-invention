import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { WidgetSnapshot } from './snapshot';

type Hex = `#${string}`;

/** Fixed widget palettes (widgets can't read the app theme at render time). */
const PALETTE: Record<'dark' | 'light', { bg: Hex; fg: Hex; muted: Hex; accent: Hex; onAccent: Hex; danger: Hex; track: Hex; ok: Hex }> = {
  dark: { bg: '#1A1729', fg: '#F5F2FF', muted: '#A9A3C2', accent: '#FF6B4A', onAccent: '#1A0E08', danger: '#FF5C7A', track: '#2E2944', ok: '#4ADE80' },
  light: { bg: '#FFFFFF', fg: '#1B1630', muted: '#625C78', accent: '#EE5533', onAccent: '#1A0E08', danger: '#E23B5B', track: '#E9E1D7', ok: '#16A34A' },
};

export const ADD_URI = 'mybudget://add';

function AddButton({ c, size }: { c: (typeof PALETTE)['dark']; size: number }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: ADD_URI }}
      accessibilityLabel="Add transaction"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundGradient: { from: '#FF6B4A', to: '#FFB547', orientation: 'TL_BR' },
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <TextWidget text="+" style={{ fontSize: size * 0.6, color: c.onAccent, fontWeight: '700' }} />
    </FlexWidget>
  );
}

/** 2×2: balance + today's spending + quick add. */
export function SmallWidget({ s }: { s: WidgetSnapshot }) {
  const c = PALETTE[s.dark ? 'dark' : 'light'];
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={`myBudget balance ${s.balance}`}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.bg, borderRadius: 24, padding: 14, flexDirection: 'column', justifyContent: 'space-between' }}
    >
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent' }}>
        <TextWidget text="BALANCE" style={{ fontSize: 10, color: c.muted, letterSpacing: 1.2, fontWeight: '600' }} />
        <AddButton c={c} size={28} />
      </FlexWidget>
      <TextWidget text={s.balance} style={{ fontSize: 24, color: c.fg, fontWeight: '700', adjustsFontSizeToFit: true }} maxLines={1} />
      <TextWidget text={`Today −${s.todaySpent}`} style={{ fontSize: 12, color: c.muted }} maxLines={1} />
    </FlexWidget>
  );
}

/** 4×2: adds the daily allowance and a budget bar. */
export function MediumWidget({ s }: { s: WidgetSnapshot }) {
  const c = PALETTE[s.dark ? 'dark' : 'light'];
  const ratio = s.budgetRatio ?? 0;
  const barColor = ratio > 1 ? c.danger : ratio >= 0.8 ? '#FFB547' : c.ok;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={`myBudget balance ${s.balance}`}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.bg, borderRadius: 24, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
    >
      <FlexWidget style={{ flexDirection: 'column', flex: 1 }}>
        <TextWidget text="BALANCE" style={{ fontSize: 10, color: c.muted, letterSpacing: 1.2, fontWeight: '600' }} />
        <TextWidget text={s.balance} style={{ fontSize: 26, color: c.fg, fontWeight: '700', adjustsFontSizeToFit: true }} maxLines={1} />
        <TextWidget text={`Today −${s.todaySpent}`} style={{ fontSize: 12, color: c.muted, marginTop: 2 }} maxLines={1} />
        {s.safeToSpend ? (
          <FlexWidget style={{ flexDirection: 'column', marginTop: 8, width: 'match_parent' }}>
            <TextWidget text={s.safeToSpend} style={{ fontSize: 12, color: ratio > 1 ? c.danger : c.fg, fontWeight: '600' }} maxLines={1} />
            <FlexWidget style={{ height: 5, width: 'match_parent', backgroundColor: c.track, borderRadius: 3, marginTop: 4, flexDirection: 'row' }}>
              <FlexWidget style={{ height: 5, width: Math.max(4, Math.round(Math.min(1, ratio) * 160)), backgroundColor: barColor, borderRadius: 3 }} />
            </FlexWidget>
          </FlexWidget>
        ) : (
          <TextWidget text="Set a budget to see your daily allowance" style={{ fontSize: 11, color: c.muted, marginTop: 8 }} maxLines={2} />
        )}
      </FlexWidget>
      <FlexWidget style={{ marginLeft: 12 }}>
        <AddButton c={c} size={48} />
      </FlexWidget>
    </FlexWidget>
  );
}

export function renderWidgetByName(name: string, s: WidgetSnapshot) {
  return name === 'MediumWidget' ? <MediumWidget s={s} /> : <SmallWidget s={s} />;
}
