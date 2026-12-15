import { describe, expect, it } from 'vitest';
import { cleanDogName, DOG_NAME_MAX, typingDogName, withDogName } from './dogName';

describe('dog name', () => {
  it('keeps letters of any alphabet, digits, spaces and hyphens', () => {
    expect(typingDogName('Бу-блик 2')).toBe('Бу-блик 2');
    expect(typingDogName('Rex!!<b>')).toBe('Rexb');
  });

  it('drops a leading space and squeezes spaces while typing', () => {
    expect(typingDogName('  Старый   Пёс')).toBe('Старый Пёс');
  });

  it('is cut to the max length', () => {
    expect(typingDogName('а'.repeat(30))).toHaveLength(DOG_NAME_MAX);
  });

  it('trims and capitalises the final name', () => {
    expect(cleanDogName(' дружок ')).toBe('Дружок');
    expect(cleanDogName('-тузик-')).toBe('Тузик');
  });

  it('gives nothing for an empty or junk name', () => {
    expect(cleanDogName('')).toBeUndefined();
    expect(cleanDogName('   ')).toBeUndefined();
    expect(cleanDogName('!!!')).toBeUndefined();
    expect(cleanDogName(undefined)).toBeUndefined();
  });

  it('puts the name into lines', () => {
    expect(withDogName('{name}! Точно, {name}.', 'Бублик')).toBe('Бублик! Точно, Бублик.');
  });
});
