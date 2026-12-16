import React from 'react';
import { fireEvent, renderWithProviders, screen } from '../../../../test/render';
import { TabBar } from '../TabBar';

function setup(index = 0) {
  const routes = ['index', 'plan', 'insights', 'me'].map(name => ({ key: `${name}-k`, name, params: undefined }));
  const navigation = {
    emit: jest.fn(() => ({ defaultPrevented: false })),
    navigate: jest.fn(),
  };
  const onAdd = jest.fn();
  renderWithProviders(
    <TabBar
      {...({ state: { index, routes }, navigation, descriptors: {}, insets: { top: 0, bottom: 0, left: 0, right: 0 } } as any)}
      onAdd={onAdd}
    />,
  );
  return { navigation, onAdd };
}

describe('TabBar', () => {
  it('renders four tabs with the add button in the middle', () => {
    setup();
    const labels = screen.getAllByRole('tab').map(t => t.props.accessibilityLabel);
    expect(labels).toEqual(['Home', 'Plan', 'Insights', 'Me']);
    expect(screen.getByRole('tab', { name: 'Home' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Add transaction' })).toBeTruthy();
  });

  it('navigates to an unfocused tab', () => {
    const { navigation } = setup();
    fireEvent.press(screen.getByRole('tab', { name: 'Insights' }));
    expect(navigation.navigate).toHaveBeenCalledWith('insights', undefined);
  });

  it('does not re-navigate to the focused tab', () => {
    const { navigation } = setup(1);
    fireEvent.press(screen.getByRole('tab', { name: 'Plan' }));
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('opens Quick Add', () => {
    const { onAdd } = setup();
    fireEvent.press(screen.getByRole('button', { name: 'Add transaction' }));
    expect(onAdd).toHaveBeenCalled();
  });
});
