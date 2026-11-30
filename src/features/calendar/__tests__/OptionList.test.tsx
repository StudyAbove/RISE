import { render, screen } from '@testing-library/react-native';

import { OptionList } from '../components/addEvent/OptionList';
import { OPTION_ROW_HEIGHT } from '../components/addEvent/OptionList.styles';

const options = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ value: `o${index}`, label: `Option ${index}` }));

const openedAt = async (count: number, selected: string) => {
  await render(<OptionList options={options(count)} selectedValue={selected} onSelect={() => {}} />);
  return screen.getByTestId('option-list').props.contentOffset.y;
};

describe('OptionList', () => {
  it('shows every option of a short list, even with a later one chosen', async () => {
    // Four classes fit, so the list starts at the top instead of hiding the first ones.
    expect(await openedAt(4, 'o3')).toBe(0);
  });

  it('opens a long list at the chosen option', async () => {
    expect(await openedAt(48, 'o10')).toBe(10 * OPTION_ROW_HEIGHT);
  });

  it('never scrolls past the end of a long list', async () => {
    // The last option ends the list instead of leaving empty space below it.
    expect(await openedAt(48, 'o47')).toBeLessThan(47 * OPTION_ROW_HEIGHT);
  });
});
