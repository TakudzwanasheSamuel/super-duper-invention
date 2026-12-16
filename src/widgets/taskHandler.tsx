import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { initDB } from '@/api/db';
import { widgetSnapshot } from './snapshot';
import { renderWidgetByName } from './Widgets';

export const WIDGET_NAMES = ['SmallWidget', 'MediumWidget'] as const;

/** Runs in Android's background task when a widget is added, updated or resized. */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      initDB();
      props.renderWidget(renderWidgetByName(props.widgetInfo.widgetName, widgetSnapshot()));
      break;
    default:
      // Taps use OPEN_APP / OPEN_URI, so there's nothing to do here.
      break;
  }
}
