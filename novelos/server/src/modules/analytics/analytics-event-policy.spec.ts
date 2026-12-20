import {
  normalizeAnalyticsEvent,
  type AnalyticsEventInput,
} from '@server/root/modules/analytics/analytics-event-policy';

const baseEvent: AnalyticsEventInput = {
  eventName: 'project_opened',
  eventVersion: 1,
  anonymousId: '22c82c3b-bddf-525e-9a4a-6d574cd23f4b',
  sessionId: 'f0b6e391-35e0-5082-9bad-7cae64ac36d3',
  projectId: 'demo-story',
  source: 'web',
  route: '/projects/demo-story',
  properties: { project_age_days: 18 },
  occurredAt: '2026-09-14T08:00:00.000Z',
};

describe('normalizeAnalyticsEvent', () => {
  it('keeps only a valid semantic event payload', () => {
    expect(
      normalizeAnalyticsEvent(baseEvent, {
        now: new Date('2026-09-14T08:01:00.000Z'),
        userId: '8b853528-3fe8-508d-8631-030f22af79de',
      }),
    ).toEqual({
      event_name: 'project_opened',
      event_version: 1,
      user_id: '8b853528-3fe8-508d-8631-030f22af79de',
      anonymous_id: baseEvent.anonymousId,
      session_id: baseEvent.sessionId,
      project_id: 'demo-story',
      chapter_id: null,
      source: 'web',
      route: '/projects/demo-story',
      properties: { project_age_days: 18 },
      occurred_at: '2026-09-14T08:00:00.000Z',
    });
  });

  it.each(['apiKey', 'prompt', 'content', 'authorization'])(
    'rejects sensitive property %s',
    (key) => {
      expect(() =>
        normalizeAnalyticsEvent(
          { ...baseEvent, properties: { [key]: 'secret' } },
          { now: new Date('2026-09-14T08:01:00.000Z'), userId: null },
        ),
      ).toThrow('ANALYTICS_PROPERTY_NOT_ALLOWED');
    },
  );

  it('rejects nested payloads instead of accepting arbitrary request data', () => {
    expect(() =>
      normalizeAnalyticsEvent(
        { ...baseEvent, properties: { project_age_days: { value: 18 } } },
        { now: new Date('2026-09-14T08:01:00.000Z'), userId: null },
      ),
    ).toThrow('ANALYTICS_PROPERTY_VALUE_INVALID');
  });

  it('allows anonymous traffic only for acquisition events', () => {
    expect(() =>
      normalizeAnalyticsEvent(baseEvent, {
        now: new Date('2026-09-14T08:01:00.000Z'),
        userId: null,
      }),
    ).toThrow('ANALYTICS_AUTH_REQUIRED');

    expect(
      normalizeAnalyticsEvent(
        {
          ...baseEvent,
          eventName: 'landing_viewed',
          projectId: undefined,
          route: '/',
          properties: {},
        },
        { now: new Date('2026-09-14T08:01:00.000Z'), userId: null },
      ).event_name,
    ).toBe('landing_viewed');
  });

  it('uses server time when the client timestamp is outside the accepted window', () => {
    expect(
      normalizeAnalyticsEvent(baseEvent, {
        now: new Date('2026-09-16T08:00:00.000Z'),
        userId: '8b853528-3fe8-508d-8631-030f22af79de',
      }).occurred_at,
    ).toBe('2026-09-16T08:00:00.000Z');
  });
});
