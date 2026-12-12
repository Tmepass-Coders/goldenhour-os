import { NextResponse } from 'next/server';
import { requireOfficial } from '../../../../lib/authServer';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import type { ChecklistItem, HandoverRow } from '../../../../types/db';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireOfficial(request, ['er_desk']);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid handover UUID.' }, { status: 400 });
    }

    const body = await request.json();
    const supabase = getSupabaseAdmin();

    const { data: existing, error: fetchErr } = await supabase
      .from('handovers')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Handover not found.' }, { status: 404 });
    }

    const handover = existing as HandoverRow;

    // Enforce strict hospital isolation: ER Desk can only modify handovers assigned to their own hospital.
    if (handover.hospital_id !== auth.official.profile.hospital_id) {
      return NextResponse.json(
        { error: 'Forbidden: ER Desk may only update handovers assigned to its own hospital.' },
        { status: 403 }
      );
    }

    const updates: Record<string, unknown> = {};

    if (typeof body?.acknowledgedByEr === 'boolean') {
      updates.acknowledged_by_er = body.acknowledgedByEr;
      updates.acknowledged_at = body.acknowledgedByEr ? new Date().toISOString() : null;
    }

    if (typeof body?.toggleChecklistItemId === 'string') {
      const targetItemId = body.toggleChecklistItemId;
      const currentList: ChecklistItem[] = Array.isArray(handover.pre_arrival_checklist)
        ? handover.pre_arrival_checklist
        : [];
      const found = currentList.some((item) => item.id === targetItemId);
      if (!found) {
        return NextResponse.json({ error: `Checklist item '${targetItemId}' not found.` }, { status: 400 });
      }
      updates.pre_arrival_checklist = currentList.map((item) =>
        item.id === targetItemId ? { ...item, done: !item.done } : item
      );
    }

    if (Object.keys(updates).length === 0 && typeof body?.markHandedOver !== 'boolean') {
      return NextResponse.json({ error: 'No valid update fields supplied.' }, { status: 400 });
    }

    let updatedHandover = handover;
    if (Object.keys(updates).length > 0) {
      const { data, error: updErr } = await supabase
        .from('handovers')
        .update(updates)
        .eq('id', id)
        .select('*')
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }
      updatedHandover = data as HandoverRow;
    }

    if (body?.markHandedOver === true) {
      await supabase
        .from('incidents')
        .update({ status: 'handed_over' })
        .eq('id', handover.incident_id);
    }

    return NextResponse.json({ handover: updatedHandover }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected error updating handover.' },
      { status: 500 }
    );
  }
}
