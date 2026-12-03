import {resolveStatusBackgroundColor} from './grid-cell-lookups';

describe('resolveStatusBackgroundColor', () => {
  it('extracts different inline CSS color formats', () => {
    expect(resolveStatusBackgroundColor({style: 'background-color: rgb(0, 200, 117);'})).toBe('rgb(0, 200, 117)');
    expect(resolveStatusBackgroundColor({style: 'color: white; background: #e2445c;'})).toBe('#e2445c');
    expect(resolveStatusBackgroundColor({style: 'background: var(--custom-status);'})).toBe('var(--custom-status)');
  });

  it('falls back to known status classes or the neutral color', () => {
    expect(resolveStatusBackgroundColor({class: 'status-cell-warning'})).toBe('#fdab3d');
    expect(resolveStatusBackgroundColor({class: 'status-cell-primary'})).toBe('#579bfc');
    expect(resolveStatusBackgroundColor({})).toBe('#64748b');
  });
});
