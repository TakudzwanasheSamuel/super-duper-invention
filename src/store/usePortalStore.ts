import { create } from 'zustand';
import { getPref, setPref } from '@/api/prefs';
import { Announcement, appVersion, fetchLatest, LatestInfo, updateState, UpdateState } from '@/features/portal/portal';

export const ANNOUNCEMENT_DISMISSED_PREF = 'portal.announcementDismissed';
export const UPDATE_DISMISSED_PREF = 'portal.updateDismissed';
const CHECK_EVERY_MS = 6 * 3600e3;

type State = {
  update: UpdateState;
  announcement: Announcement | null;
  checkedAt: number;
};
type Actions = {
  check: (opts?: { force?: boolean; fetcher?: () => Promise<LatestInfo | null>; now?: number }) => Promise<void>;
  dismissAnnouncement: () => void;
  dismissUpdate: () => void;
};

export const usePortalStore = create<State & Actions>((set, get) => ({
  update: { kind: 'none' },
  announcement: null,
  checkedAt: 0,

  check: async ({ force = false, fetcher = () => fetchLatest(), now = Date.now() } = {}) => {
    if (!force && now - get().checkedAt < CHECK_EVERY_MS) return;
    set({ checkedAt: now });
    const latest = await fetcher();
    if (!latest) return;
    let update = updateState(appVersion(), latest);
    // A plain "new version" nudge can be dismissed per version; a required update can't.
    if (update.kind === 'available' && getPref(UPDATE_DISMISSED_PREF) === update.version) update = { kind: 'none' };
    const a = latest.announcement;
    set({ update, announcement: a && getPref(ANNOUNCEMENT_DISMISSED_PREF) !== a.id ? a : null });
  },

  dismissAnnouncement: () => {
    const a = get().announcement;
    if (a) setPref(ANNOUNCEMENT_DISMISSED_PREF, a.id);
    set({ announcement: null });
  },

  dismissUpdate: () => {
    const u = get().update;
    if (u.kind !== 'available') return;
    setPref(UPDATE_DISMISSED_PREF, u.version);
    set({ update: { kind: 'none' } });
  },
}));
