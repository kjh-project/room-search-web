import { describe, expect, it } from 'vitest';
import { listingLink, sharedListingId } from './share.js';

describe('매물 공유 링크', () => {
  it('링크를 만든다', () => {
    expect(listingLink(12, 'https://roomsearch.duckdns.org')).toBe('https://roomsearch.duckdns.org/?listing=12');
  });
  it('주소에서 매물 번호를 읽는다', () => {
    expect(sharedListingId('?listing=12')).toBe(12);
    expect(sharedListingId('?listing=abc')).toBeNull();
    expect(sharedListingId('?listing=-3')).toBeNull();
    expect(sharedListingId('')).toBeNull();
  });
});
