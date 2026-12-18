import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATCH as reviewReport, POST as dispatch } from '../src/app/api/dispatch/route';
import { POST as submitReport } from '../src/app/api/public/reports/route';
import { findDuplicateIncident, type MergeCandidateIncident } from '../src/lib/duplicateMerge';
import { decodeSmsPayload } from '../src/lib/smsPayload';
import { publicReportRateLimiter } from '../src/lib/rateLimit';

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), requireOfficial: vi.fn() }));
vi.mock('../src/lib/supabaseAdmin', () => ({ getSupabaseAdmin: () => db }));
vi.mock('../src/lib/authServer', () => ({ requireOfficial: db.requireOfficial }));

const incidentId = '00000000-0000-4000-8000-000000000001';
const hospitalId = '00000000-0000-4000-8000-000000000002';
const version = '2026-12-12T20:00:00Z';
const triageInput = { avpu: 'A', bleeding: 'NONE', airway: 'CLEAR', mechanism: 'TWO_WHEELER_MODERATE' };
const publicBody = { crashLat: 13.1365, crashLng: 77.5646, locationLabel: 'Test marker', triageInput };

function request(method: string, body: unknown, ip = '192.0.2.1') {
  return new Request('http://localhost', {
    method,
    headers: { 'x-forwarded-for': ip, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  publicReportRateLimiter.reset();
  db.requireOfficial.mockResolvedValue({ ok: true, official: { userId: 'dispatcher' } });
});

describe('Public report intake and review', () => {
  it('throttles the eleventh request before reading the database and keeps IP buckets separate', async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await submitReport(request('POST', { ...publicBody, crashLat: null }));
      expect(response.status).toBe(400);
    }
    const throttled = await submitReport(request('POST', publicBody));
    expect(throttled.status).toBe(429);
    expect(Number(throttled.headers.get('retry-after'))).toBeGreaterThan(0);
    const differentClient = await submitReport(request('POST', null, '192.0.2.2'));
    expect(differentClient.status).toBe(400);
    expect(db.from).not.toHaveBeenCalled();
  });

  it('queues a public report with no hospital lookup, hospital assignment, or ER notification', async () => {
    const query = { select: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), gte: vi.fn().mockReturnThis(),
      lte: vi.fn().mockResolvedValue({ data: [], error: null }) };
    db.from.mockReturnValue(query);
    db.rpc.mockImplementation(async (_name, { p_incident, p_report }) => ({
      data: {
        incident: { ...p_incident, dispatcher_confirmation_required: true, status: 'triaged', report_count: 1 },
        report: p_report,
      },
      error: null,
    }));
    const response = await submitReport(request('POST', publicBody));
    expect(response.status).toBe(201);
    expect(db.from.mock.calls).toEqual([['incidents']]);
    expect(db.rpc).toHaveBeenCalledOnce();
    expect(db.rpc).toHaveBeenCalledWith('commit_report_intake', expect.objectContaining({
      p_incident: expect.objectContaining({ sms_payload: expect.stringMatching(/\|NONE$/) }),
    }));
    expect(db.rpc.mock.calls[0][1].p_incident).not.toHaveProperty('selected_hospital_id');
    expect((await response.json()).receipt).toMatchObject({
      dispatcherConfirmationRequired: true, smsPayload: expect.stringMatching(/\|NONE$/),
    });
  });

  it('blocks hospital routing and handover from the dispatch API before explicit review', async () => {
    const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { status: 'triaged', dispatcher_confirmation_required: true } }) };
    db.from.mockReturnValue(query);
    const response = await dispatch(request('POST', { incidentId, hospitalId }));
    expect(response.status).toBe(409);
    expect(db.from.mock.calls).toEqual([['incidents']]);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('only records confirmation against the reviewed incident version', async () => {
    const query = {
      update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: { id: incidentId } }),
    };
    db.from.mockReturnValue(query);
    const response = await reviewReport(request('PATCH', { action: 'confirm', incidentId, updatedAt: version }));
    expect(response.status).toBe(200);
    expect(query.eq).toHaveBeenCalledWith('updated_at', version);
    expect(query.eq).toHaveBeenCalledWith('dispatcher_confirmation_required', true);
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({
      dispatcher_confirmation_required: false, dispatcher_reviewed_by: 'dispatcher',
    }));
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('rejects an empty SMS coordinate instead of reading it as zero', () => {
    expect(() => decodeSmsPayload('GH1|TEST|,77.5646|L3|ANC1|NONE')).toThrow('Invalid coordinates');
    expect(() => decodeSmsPayload('GH1|TEST|13.1365,77.5646,1|L3|ANC1|NONE')).toThrow('Invalid coordinates');
  });

  it('does not round a report outside 300 metres into the duplicate window', () => {
    const nowMs = Date.parse(version);
    const candidate: MergeCandidateIncident = {
      id: incidentId, incident_code: 'GH-TEST', status: 'triaged', crash_lat: 0, crash_lng: 0,
      created_at: new Date(nowMs - 10 * 60_000).toISOString(),
      avpu: 'A', bleeding: 'NONE', airway: 'CLEAR', mechanism: 'TWO_WHEELER_MODERATE',
      triage_level: 'L3', triage_score: 1,
    };
    const lookup = (metres: number, reportedAtMs = nowMs) => findDuplicateIncident({
      crashLat: 0, crashLng: metres / 6_371_000 * 180 / Math.PI, reportedAtMs, candidates: [candidate],
    });
    expect(lookup(299.9)).not.toBeNull();
    expect(lookup(300.1)).toBeNull();
    expect(lookup(100, nowMs + 1)).toBeNull();
    expect(lookup(100)?.candidate.id).toBe(incidentId);
  });
});
