import React from 'react';
import { Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { act, fireEvent, renderWithProviders, screen } from '../../../../test/render';
import {
  AmountText,
  Button,
  Card,
  Chip,
  CurrencyBadge,
  EmptyState,
  IconButton,
  Screen,
  SectionHeader,
  SegmentedControl,
  splitAmount,
  useToast,
} from '@/components/ui';

describe('splitAmount', () => {
  it('splits into grouped whole part and two-digit cents', () => {
    expect(splitAmount(1234.5)).toEqual({ negative: false, positive: true, whole: '1,234', cents: '50' });
    expect(splitAmount(-0.07)).toMatchObject({ negative: true, whole: '0', cents: '07' });
    expect(splitAmount(NaN)).toMatchObject({ whole: '0', cents: '00', positive: false });
    expect(splitAmount(19.999)).toMatchObject({ whole: '20', cents: '00' });
  });
});

describe('AmountText', () => {
  it('renders symbol, whole and cents with an accessible label', () => {
    renderWithProviders(<AmountText value={1234.5} currency="USD" testID="amt" />);
    expect(screen.getByTestId('amt')).toHaveTextContent('$1,234.50');
    expect(screen.getByLabelText('1,234.50 US dollars')).toBeTruthy();
  });

  it('shows signs and ZiG prefix', () => {
    renderWithProviders(<AmountText value={5} currency="ZiG" showSign testID="a" />);
    expect(screen.getByTestId('a')).toHaveTextContent('+ZiG 5.00');
  });

  it('masks figures in privacy mode', () => {
    renderWithProviders(<AmountText value={99} currency="USD" masked testID="m" />);
    expect(screen.getByTestId('m')).toHaveTextContent('••••');
    expect(screen.getByLabelText('Amount hidden')).toBeTruthy();
  });
});

describe('Button', () => {
  it('fires onPress with a haptic tick', () => {
    const onPress = jest.fn();
    renderWithProviders(<Button label="Save" onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalled();
  });

  it('does nothing while disabled or loading', () => {
    const onPress = jest.fn();
    const { rerender } = renderWithProviders(<Button label="Save" disabled onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    rerender(<Button label="Save" loading onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it.each(['primary', 'secondary', 'ghost', 'danger'] as const)('renders the %s variant', variant => {
    renderWithProviders(<Button label={variant} variant={variant} icon="add" />);
    expect(screen.getByText(variant)).toBeTruthy();
  });
});

describe('Card', () => {
  it('renders static and pressable cards', () => {
    const onPress = jest.fn();
    renderWithProviders(
      <>
        <Card variant="hero">
          <Text>hero</Text>
        </Card>
        <Card variant="raised" onPress={onPress} accessibilityLabel="Open">
          <Text>tap</Text>
        </Card>
      </>,
    );
    expect(screen.getByText('hero')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Open' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('Chip', () => {
  it('exposes selection state and fires selection haptic', () => {
    const onPress = jest.fn();
    renderWithProviders(<Chip label="Groceries" icon="shopping-cart" selected onPress={onPress} />);
    const chip = screen.getByRole('button', { name: 'Groceries' });
    expect(chip).toBeSelected();
    fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
    expect(Haptics.selectionAsync).toHaveBeenCalled();
  });
});

describe('SegmentedControl', () => {
  it('changes value and ignores taps on the active segment', () => {
    const onChange = jest.fn();
    renderWithProviders(
      <SegmentedControl
        segments={[
          { value: 'expense', label: 'Expense' },
          { value: 'income', label: 'Income' },
        ]}
        value="expense"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('tab', { name: 'Expense' })).toBeSelected();
    fireEvent.press(screen.getByRole('tab', { name: 'Expense' }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('tab', { name: 'Income' }));
    expect(onChange).toHaveBeenCalledWith('income');
  });
});

describe('Toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function Trigger({ withAction }: { withAction?: () => void }) {
    const toast = useToast();
    return (
      <Button
        label="go"
        onPress={() =>
          toast.show({
            message: 'Saved',
            action: withAction ? { label: 'Undo', onPress: withAction } : undefined,
          })
        }
      />
    );
  }

  it('shows and auto-dismisses', () => {
    renderWithProviders(<Trigger />);
    fireEvent.press(screen.getByText('go'));
    expect(screen.getByText('Saved')).toBeTruthy();
    act(() => jest.advanceTimersByTime(3300));
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('runs the action and closes', () => {
    const undo = jest.fn();
    renderWithProviders(<Trigger withAction={undo} />);
    fireEvent.press(screen.getByText('go'));
    fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalled();
    expect(screen.queryByText('Saved')).toBeNull();
  });
});

describe('misc', () => {
  it('IconButton is labelled', () => {
    const onPress = jest.fn();
    renderWithProviders(<IconButton icon="close" label="Close" onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('SectionHeader action', () => {
    const onAction = jest.fn();
    renderWithProviders(<SectionHeader title="Recent" action="See all" onAction={onAction} />);
    expect(screen.getByRole('header')).toHaveTextContent('Recent');
    fireEvent.press(screen.getByText('See all'));
    expect(onAction).toHaveBeenCalled();
  });

  it('EmptyState with action', () => {
    const onAction = jest.fn();
    renderWithProviders(
      <EmptyState icon="wallet" title="Nothing yet" message="Log your first" actionLabel="Add" onAction={onAction} />,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(onAction).toHaveBeenCalled();
  });

  it('CurrencyBadge', () => {
    renderWithProviders(<CurrencyBadge currency="ZiG" />);
    expect(screen.getByLabelText('ZiG')).toBeTruthy();
  });

  it('Screen renders header and content', () => {
    renderWithProviders(
      <Screen title="Plan" subtitle="December">
        <Text>body</Text>
      </Screen>,
    );
    expect(screen.getByRole('header')).toHaveTextContent('Plan');
    expect(screen.getByText('December')).toBeTruthy();
    expect(screen.getByText('body')).toBeTruthy();
  });
});
