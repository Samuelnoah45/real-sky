import { normalisePhone } from './phone';

describe('normalisePhone', () => {
  it.each([
    ['0911 23 45 67', '+251911234567'],
    ['911234567', '+251911234567'],
    ['+251 911 234 567', '+251911234567'],
    ['00251911234567', '+251911234567'],
    ['+2510911234567', '+251911234567'],
    ['0712345678', '+251712345678'],
    ['011-551-2345', '+251115512345'],
    ['+1 (202) 555-0147', '+12025550147'],
  ])('%s becomes %s', (input, expected) => expect(normalisePhone(input)).toBe(expected));

  it('keeps what it does not recognise and turns blanks into null', () => {
    expect(normalisePhone('ext 12')).toBe('ext 12');
    expect(normalisePhone('8080')).toBe('8080');
    expect(normalisePhone('  ')).toBeNull();
    expect(normalisePhone(undefined)).toBeNull();
  });
});
