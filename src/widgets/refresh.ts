import { Platform } from 'react-native';
import { widgetSnapshot } from './snapshot';
import { renderWidgetByName } from './Widgets';
import { WIDGET_NAMES } from './taskHandler';

let timer: ReturnType<typeof setTimeout> | null = null;

type Updater = (args: { widgetName: string; renderWidget: () => unknown; widgetNotFound?: () => void }) => Promise<void>;

/** Re-render any widgets on the home screen (Android only), debounced. */
export function refreshWidgets(delayMs = 800, updater?: Updater) {
  if (Platform.OS !== 'android') return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    timer = null;
    try {
      const requestWidgetUpdate: Updater =
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        updater ?? require('react-native-android-widget').requestWidgetUpdate;
      const s = widgetSnapshot();
      for (const widgetName of WIDGET_NAMES) {
        await requestWidgetUpdate({ widgetName, renderWidget: () => renderWidgetByName(widgetName, s), widgetNotFound: () => {} });
      }
    } catch (e) {
      if (__DEV__) console.warn('Widget refresh skipped:', e);
    }
  }, delayMs);
}
