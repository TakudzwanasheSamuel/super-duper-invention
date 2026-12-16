import React from 'react';
import { fireEvent, renderWithProviders, screen } from '../../../../test/render';
import { BarChart } from '../BarChart';
import { CalendarHeatmap, heatStep } from '../CalendarHeatmap';
import { DonutChart } from '../DonutChart';
import RateHistoryChart, { linePath } from '../RateHistoryChart';
import { useRateStore } from '@/store/useRateStore';

const fmt = (v: number) => `$${(v / 100).toFixed(2)}`;

describe('BarChart', () => {
  const data = [
    { key: 'a', label: 'Oct', value: 1000 },
    { key: 'b', label: 'Nov', value: 0 },
    { key: 'c', label: 'Dec', value: 2500 },
  ];

  it('shows the highlighted value and lets you tap another bar', () => {
    const onSelect = jest.fn();
    renderWithProviders(<BarChart testID="bc" data={data} highlightKey="c" formatValue={fmt} onSelect={onSelect} />);
    expect(screen.getByTestId('bc-value')).toHaveTextContent('Dec: $25.00');
    fireEvent.press(screen.getByRole('button', { name: 'Oct $10.00' }));
    expect(screen.getByTestId('bc-value')).toHaveTextContent('Oct: $10.00');
    expect(onSelect).toHaveBeenCalledWith('a');
  });
});

describe('CalendarHeatmap', () => {
  it('buckets values into five steps', () => {
    expect(heatStep(0, 100)).toBe(0);
    expect(heatStep(1, 100)).toBe(1);
    expect(heatStep(50, 100)).toBe(3);
    expect(heatStep(100, 100)).toBe(5);
    expect(heatStep(10, 0)).toBe(0);
  });

  it('lays out Monday-first and reports a tapped day', () => {
    const values = new Array(31).fill(0);
    values[3] = 1500;
    // Dec 2026 starts on a Tuesday (2)
    renderWithProviders(
      <CalendarHeatmap testID="cal" values={values} firstWeekday={2} formatValue={fmt} monthLabel="Dec" today={16} />,
    );
    fireEvent.press(screen.getByTestId('cal-day-4'));
    expect(screen.getByTestId('cal-value')).toHaveTextContent('4 Dec: $15.00');
    expect(screen.getByLabelText('5 Dec: no spending')).toBeTruthy();
  });
});

describe('DonutChart', () => {
  it('renders centre content and clears selection', () => {
    const onSelect = jest.fn();
    const { getByText } = renderWithProviders(
      <DonutChart
        slices={[
          { key: '1', value: 3, color: '#f00', label: 'A' },
          { key: '2', value: 1, color: '#0f0', label: 'B' },
        ]}
        selected="1"
        onSelect={onSelect}
      >
        <></>
      </DonutChart>,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Clear selection' }));
    expect(onSelect).toHaveBeenCalledWith(null);
    expect(getByText).toBeTruthy();
  });
});

describe('RateHistoryChart', () => {
  it('builds a path scaled to the box', () => {
    const { d, points } = linePath([10, 20, 15], 112, 52, 6);
    expect(points[0]).toEqual({ x: 6, y: 46 });
    expect(points[1]).toEqual({ x: 56, y: 6 });
    expect(d.startsWith('M6.0,46.0 L56.0,6.0')).toBe(true);
    expect(linePath([], 100, 100).d).toBe('');
  });

  it('shows an empty state with too little history', () => {
    useRateStore.setState({ rateHistory: [{ id: 1, rate: 25, timestamp: 1 }] });
    renderWithProviders(<RateHistoryChart />);
    expect(screen.getByText('Rate history')).toBeTruthy();
  });

  it('says "No change" when the rate is flat', () => {
    useRateStore.setState({
      rateHistory: [
        { id: 1, rate: 26.8, timestamp: new Date(2026, 11, 1).getTime() },
        { id: 2, rate: 25, timestamp: new Date(2026, 11, 2).getTime() },
        { id: 3, rate: 26.8, timestamp: new Date(2026, 11, 3).getTime() },
      ],
    });
    renderWithProviders(<RateHistoryChart />);
    expect(screen.getByText('No change since 1 Dec')).toBeTruthy();
  });

  it('shows change and latest value', () => {
    useRateStore.setState({
      rateHistory: [
        { id: 1, rate: 25, timestamp: new Date(2026, 10, 1).getTime() },
        { id: 2, rate: 27.5, timestamp: new Date(2026, 11, 1).getTime() },
      ],
    });
    renderWithProviders(<RateHistoryChart />);
    expect(screen.getByText('▲ 10.0% since 1 Nov')).toBeTruthy();
    expect(screen.getByTestId('rate-chart-value')).toHaveTextContent('1 Dec: 27.50 ZiG');
  });
});
