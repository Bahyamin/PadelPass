import { describe, expect, it } from 'vitest';
import {
  active,
  confirmed,
  confirmedOverlapping,
  notCancelled,
  overlapping,
  startingIn,
} from '../../src/utils/queryHelpers.js';

const FROM = new Date('2026-12-05T10:00:00Z');
const TO = new Date('2026-12-05T11:30:00Z');

describe('query helpers', () => {
  it('active and confirmed', () => {
    expect(active()).toEqual({ isActive: true });
    expect(confirmed()).toEqual({ status: 'CONFIRMED' });
    expect(notCancelled()).toEqual({ status: { not: 'CANCELLED' } });
  });

  it('overlapping: starts before the end and ends after the start', () => {
    expect(overlapping(FROM, TO)).toEqual({
      startTime: { lt: TO },
      endTime: { gt: FROM },
    });
  });

  it('startingIn: starts in [from, to)', () => {
    expect(startingIn(FROM, TO)).toEqual({
      startTime: { gte: FROM, lt: TO },
    });
  });

  it('confirmedOverlapping combines both rules', () => {
    expect(confirmedOverlapping(FROM, TO)).toEqual({
      status: 'CONFIRMED',
      startTime: { lt: TO },
      endTime: { gt: FROM },
    });
  });

  it('confirmedOverlapping can leave one booking out', () => {
    expect(confirmedOverlapping(FROM, TO, { exceptId: 7 })).toMatchObject({
      id: { not: 7 },
    });
    expect(confirmedOverlapping(FROM, TO, {})).not.toHaveProperty('id');
  });

  it('returns a new object at each call', () => {
    const first = active();
    first.isActive = false;
    expect(active()).toEqual({ isActive: true });
    expect(overlapping(FROM, TO)).not.toBe(overlapping(FROM, TO));
  });
});
