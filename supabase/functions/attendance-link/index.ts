import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface TemporaryAttendanceLinkRow {
  id: string;
  token: string;
  label: string;
  plant: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  durationLabel: string;
  requireHeadOfficeGps?: boolean;
  revoked?: boolean;
  punchCount?: number;
  lastPunchAt?: string;
}

interface AttendanceLinkRequest {
  action?: 'session' | 'punch';
  token?: string;
  employeeId?: string;
  type?: 'IN' | 'OUT';
  locationStamp?: Record<string, unknown>;
  evidence?: Record<string, unknown>;
}

const IST_OFFSET_MS = 19800000;

function getIstParts(nowMs: number): { today: string; yesterday: string; timeStr: string } {
  const istToday = new Date(nowMs + IST_OFFSET_MS);
  const istYesterday = new Date(nowMs + IST_OFFSET_MS - 86400000);
  const iso = istToday.toISOString();
  return {
    today: iso.slice(0, 10),
    yesterday: istYesterday.toISOString().slice(0, 10),
    timeStr: iso.slice(11, 19),
  };
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function loadLinksContainer(
  adminClient: ReturnType<typeof createClient>
): Promise<{ links: TemporaryAttendanceLinkRow[]; source: 'hr_settings' | 'portal_state' }> {
  const { data: settingsRow } = await adminClient
    .from('pk_hr_settings')
    .select('data')
    .eq('key', 'pk_hr_attendance_links')
    .maybeSingle();

  if (settingsRow && Array.isArray(settingsRow.data)) {
    return { links: settingsRow.data as TemporaryAttendanceLinkRow[], source: 'hr_settings' };
  }

  const { data: stateRow } = await adminClient
    .from('pk_portal_state')
    .select('data')
    .eq('key', 'hr_setting_pk_hr_attendance_links')
    .maybeSingle();

  if (stateRow && Array.isArray(stateRow.data)) {
    return { links: stateRow.data as TemporaryAttendanceLinkRow[], source: 'portal_state' };
  }

  return { links: [], source: 'hr_settings' };
}

function validateLinkToken(
  links: TemporaryAttendanceLinkRow[],
  rawToken: string,
  nowMs: number
): { valid: boolean; status: 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'INVALID'; link?: TemporaryAttendanceLinkRow } {
  const cleanToken = (rawToken || '').trim();
  if (!cleanToken) {
    return { valid: false, status: 'INVALID' };
  }
  const link = links.find((l) => l && typeof l.token === 'string' && l.token.trim() === cleanToken);
  if (!link) {
    return { valid: false, status: 'INVALID' };
  }
  if (link.revoked) {
    return { valid: false, status: 'REVOKED', link };
  }
  const expMs = new Date(link.expiresAt).getTime();
  if (!Number.isFinite(expMs) || nowMs >= expMs) {
    return { valid: false, status: 'EXPIRED', link };
  }
  return { valid: true, status: 'ACTIVE', link };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ valid: false, status: 'ERROR', error: 'Server configuration missing.' }, 500);
    }

    const body = (await req.json().catch(() => null)) as AttendanceLinkRequest | null;
    if (!body) {
      return jsonResponse({ valid: false, status: 'INVALID', error: 'Invalid request payload.' }, 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const serverNow = Date.now();
    const { links, source } = await loadLinksContainer(adminClient);
    const check = validateLinkToken(links, body.token || '', serverNow);

    if (!check.valid || !check.link) {
      return jsonResponse({
        valid: false,
        status: check.status,
        link: check.link || null,
        serverNow,
        error:
          check.status === 'EXPIRED'
            ? 'This temporary attendance link has expired.'
            : check.status === 'REVOKED'
              ? 'This attendance link was deactivated by HR / Admin.'
              : 'Invalid or unknown attendance camera link.',
      });
    }

    const activeLink = check.link;
    const { today, yesterday, timeStr } = getIstParts(serverNow);

    if (body.action === 'session' || !body.action) {
      const plantMatches = (empPlant: unknown, linkPlant: unknown): boolean => {
        const lp = String(linkPlant || '').trim().toLowerCase();
        if (!lp || lp === 'all') return true;
        const ep = String(empPlant || '').trim().toLowerCase();
        if (!ep || ep === 'all') return true;
        return ep === lp || ep.includes(lp) || lp.includes(ep);
      };

      const parseDescriptors = (raw: unknown): number[][] => {
        let arr: unknown = raw;
        if (typeof raw === 'string') {
          try {
            arr = JSON.parse(raw);
          } catch {
            return [];
          }
        }
        if (!Array.isArray(arr)) return [];
        return arr.filter((v): v is number[] => Array.isArray(v) && v.length > 0);
      };

      const [{ data: empRows }, { data: stateEmpRow }, { data: attRows }, { data: cfgRow }] = await Promise.all([
        adminClient
          .from('pk_employees')
          .select('id, name, designation, department, shift, plant, location_id, face_enrolled, face_descriptors, embedding_dimensions, wears_glasses, status, is_active'),
        adminClient
          .from('pk_portal_state')
          .select('data')
          .eq('key', 'pk_hr_employees')
          .maybeSingle(),
        adminClient
          .from('pk_attendance_logs')
          .select('id, employee_id, employee_name, department, punch_date, in_time, out_time, total_work_minutes, status, shift_name, plant, in_location, out_location, in_evidence, out_evidence')
          .in('punch_date', [today, yesterday]),
        adminClient
          .from('pk_hr_settings')
          .select('data')
          .eq('key', 'pk_terminal_config')
          .maybeSingle(),
      ]);

      const empById = new Map<string, Record<string, unknown>>();

      for (const r of Array.isArray(empRows) ? empRows : []) {
        const id = String(r?.id || '').trim();
        if (!id) continue;
        if (r?.is_active === false || String(r?.status || '').toUpperCase() === 'INACTIVE') continue;
        const vecs = parseDescriptors(r?.face_descriptors);
        if (vecs.length === 0) continue;
        if (!plantMatches(r?.plant, activeLink.plant)) continue;
        const firstLen = vecs[0]?.length || 128;
        empById.set(id, {
          id,
          name: String(r?.name || 'Staff'),
          designation: String(r?.designation || 'Staff'),
          department: String(r?.department || 'Operations'),
          shift: String(r?.shift || 'General (09:00 - 18:00)'),
          plant: String(r?.plant || 'Mumbai'),
          locationId: r?.location_id ? String(r.location_id) : undefined,
          faceEnrolled: true,
          faceDescriptors: vecs,
          embeddingDimensions: r?.embedding_dimensions === 512 || firstLen === 512 ? 512 : 128,
          wearsGlasses: Boolean(r?.wears_glasses),
          status: String(r?.status || 'ACTIVE'),
        });
      }

      // Merge fallback employees stored in pk_portal_state (pk_hr_employees) when not present in pk_employees
      if (stateEmpRow && Array.isArray(stateEmpRow.data)) {
        for (const emp of stateEmpRow.data as Array<Record<string, unknown>>) {
          const id = String(emp?.id || '').trim();
          if (!id || empById.has(id)) continue;
          if (emp?.isActive === false || String(emp?.status || '').toUpperCase() === 'INACTIVE') continue;
          const vecs = parseDescriptors(emp?.faceDescriptors);
          if (vecs.length === 0) continue;
          if (!plantMatches(emp?.plant, activeLink.plant)) continue;
          const firstLen = vecs[0]?.length || 128;
          empById.set(id, {
            id,
            name: String(emp?.name || 'Staff'),
            designation: String(emp?.designation || emp?.role || 'Staff'),
            department: String(emp?.department || 'Operations'),
            shift: String(emp?.shift || 'General (09:00 - 18:00)'),
            plant: String(emp?.plant || 'Mumbai'),
            locationId: emp?.locationId ? String(emp.locationId) : undefined,
            faceEnrolled: true,
            faceDescriptors: vecs,
            embeddingDimensions: emp?.embeddingDimensions === 512 || firstLen === 512 ? 512 : 128,
            wearsGlasses: Boolean(emp?.wearsGlasses),
            status: String(emp?.status || 'ACTIVE'),
          });
        }
      }

      const employees = Array.from(empById.values());

      const attendanceRecords = (Array.isArray(attRows) ? attRows : []).map((r) => ({
        id: String(r.id),
        employeeId: String(r.employee_id),
        employeeName: String(r.employee_name || 'Staff'),
        department: String(r.department || 'Operations'),
        date: String(r.punch_date || '').slice(0, 10),
        inTime: r.in_time ? String(r.in_time) : undefined,
        outTime: r.out_time ? String(r.out_time) : undefined,
        totalWorkMinutes: typeof r.total_work_minutes === 'number' ? r.total_work_minutes : undefined,
        status: String(r.status || 'PRESENT'),
        shiftName: r.shift_name ? String(r.shift_name) : undefined,
        plant: r.plant ? String(r.plant) : 'Mumbai',
        inLocation: r.in_location || undefined,
        outLocation: r.out_location || undefined,
        inEvidence: r.in_evidence || undefined,
        outEvidence: r.out_evidence || undefined,
      }));

      return jsonResponse({
        valid: true,
        status: 'ACTIVE',
        serverNow,
        link: activeLink,
        terminalConfig: cfgRow?.data || null,
        employees,
        attendanceRecords,
      });
    }

    if (body.action === 'punch') {
      const empId = String(body.employeeId || '').trim();
      const punchType = body.type === 'OUT' ? 'OUT' : 'IN';
      if (!empId) {
        return jsonResponse({ valid: true, status: 'ERROR', error: 'Employee ID missing.' }, 400);
      }

      const { data: tableEmp } = await adminClient
        .from('pk_employees')
        .select('id, name, department, shift, plant, is_active, status')
        .eq('id', empId)
        .maybeSingle();

      let empRow: { id: string; name: string; department: string; shift: string; plant: string; isActive: boolean } | null = null;
      if (tableEmp && tableEmp.is_active !== false && String(tableEmp.status || '').toUpperCase() !== 'INACTIVE') {
        empRow = {
          id: String(tableEmp.id),
          name: String(tableEmp.name || 'Staff'),
          department: String(tableEmp.department || 'Operations'),
          shift: String(tableEmp.shift || 'General (09:00 - 18:00)'),
          plant: String(tableEmp.plant || 'Mumbai'),
          isActive: true,
        };
      } else {
        const { data: stateEmpRow } = await adminClient
          .from('pk_portal_state')
          .select('data')
          .eq('key', 'pk_hr_employees')
          .maybeSingle();
        if (stateEmpRow && Array.isArray(stateEmpRow.data)) {
          const found = (stateEmpRow.data as Array<Record<string, unknown>>).find(
            (e) => String(e?.id || '').trim() === empId && e?.isActive !== false && String(e?.status || '').toUpperCase() !== 'INACTIVE'
          );
          if (found) {
            empRow = {
              id: empId,
              name: String(found.name || 'Staff'),
              department: String(found.department || 'Operations'),
              shift: String(found.shift || 'General (09:00 - 18:00)'),
              plant: String(found.plant || 'Mumbai'),
              isActive: true,
            };
          }
        }
      }

      if (!empRow) {
        return jsonResponse({ valid: true, status: 'ERROR', error: 'Employee profile not active.' }, 404);
      }

      const { data: recentLogs, error: logReadErr } = await adminClient
        .from('pk_attendance_logs')
        .select('*')
        .eq('employee_id', empId)
        .in('punch_date', [today, yesterday]);

      if (logReadErr) {
        return jsonResponse({ valid: true, status: 'ERROR', error: logReadErr.message }, 500);
      }

      const rows = Array.isArray(recentLogs) ? recentLogs : [];
      const existingToday = rows.find((r) => String(r.punch_date || '').slice(0, 10) === today);

      const openNightPrev =
        punchType === 'OUT' && !existingToday
          ? rows.find((r) => {
              const rowDate = String(r.punch_date || '').slice(0, 10);
              if (rowDate !== yesterday || !r.in_time || r.out_time) return false;
              const [y, m, d] = rowDate.split('-').map(Number);
              const [ih, im, is] = String(r.in_time).split(':').map(Number);
              const inUtcApprox = Date.UTC(y, (m || 1) - 1, d || 1, ih || 0, im || 0, is || 0) - IST_OFFSET_MS;
              return (serverNow - inUtcApprox) / 3600000 <= 20;
            })
          : undefined;

      const targetRow = existingToday || openNightPrev;
      let savedRecord: Record<string, unknown>;
      const evObj = body.evidence as Record<string, unknown> | undefined;
      const snapshotUrl = typeof evObj?.snapshotDataUrl === 'string' ? evObj.snapshotDataUrl : null;
      const similarityNum = typeof evObj?.similarity === 'number' ? Number((evObj.similarity * 100).toFixed(2)) : null;

      if (punchType === 'OUT' && targetRow && targetRow.in_time) {
        const targetDate = String(targetRow.punch_date || today).slice(0, 10);
        const [inH, inM] = String(targetRow.in_time || '09:00').split(':').map(Number);
        const [outH, outM] = timeStr.split(':').map(Number);
        let diffMins = outH * 60 + outM - (inH * 60 + inM);
        if (diffMins < 0) diffMins += 1440;
        const totalMinutes = Math.max(0, diffMins);
        const nextStatus =
          totalMinutes < 240
            ? 'HALF_DAY'
            : targetRow.status === 'HALF_DAY'
              ? 'PRESENT'
              : String(targetRow.status || 'PRESENT');

        const { error: updErr } = await adminClient
          .from('pk_attendance_logs')
          .update({
            type: 'OUT',
            out_time: timeStr,
            out_location: body.locationStamp || null,
            out_evidence: body.evidence || null,
            total_work_minutes: totalMinutes,
            status: nextStatus,
            snapshot_url: snapshotUrl || targetRow.snapshot_url || null,
          })
          .eq('id', String(targetRow.id));

        if (updErr) {
          return jsonResponse({ valid: true, status: 'ERROR', error: updErr.message }, 500);
        }

        savedRecord = {
          id: String(targetRow.id),
          employeeId: empId,
          employeeName: String(targetRow.employee_name || empRow.name),
          department: String(targetRow.department || empRow.department || 'Operations'),
          date: targetDate,
          inTime: String(targetRow.in_time),
          outTime: timeStr,
          totalWorkMinutes: totalMinutes,
          status: nextStatus,
          shiftName: String(targetRow.shift_name || empRow.shift || 'General (09:00 - 18:00)'),
          plant: String(targetRow.plant || empRow.plant || 'Mumbai'),
          inLocation: targetRow.in_location || undefined,
          outLocation: body.locationStamp || undefined,
          inEvidence: targetRow.in_evidence || undefined,
          outEvidence: body.evidence || undefined,
        };
      } else if (!targetRow || !targetRow.in_time) {
        const isLate = timeStr > '09:15:00';
        const nextStatus = isLate ? 'LATE' : 'PRESENT';
        const recId = `REC-${serverNow}-${Math.random().toString(36).substring(2, 6)}`;
        const resolvedPlant = String(empRow.plant || (activeLink.plant !== 'ALL' ? activeLink.plant : 'Mumbai'));

        const insertPayload = {
          id: recId,
          employee_id: empId,
          employee_name: empRow.name,
          department: empRow.department,
          punch_date: today,
          type: 'IN',
          in_time: timeStr,
          status: nextStatus,
          shift_name: empRow.shift,
          total_work_minutes: 0,
          plant: resolvedPlant,
          in_location: body.locationStamp || null,
          in_evidence: body.evidence || null,
          confidence: similarityNum,
          snapshot_url: snapshotUrl,
        };

        const { error: insErr } = await adminClient
          .from('pk_attendance_logs')
          .upsert(insertPayload, { onConflict: 'id' });

        if (insErr) {
          return jsonResponse({ valid: true, status: 'ERROR', error: insErr.message }, 500);
        }

        savedRecord = {
          id: recId,
          employeeId: empId,
          employeeName: insertPayload.employee_name,
          department: insertPayload.department,
          date: today,
          inTime: timeStr,
          status: nextStatus,
          shiftName: insertPayload.shift_name,
          plant: resolvedPlant,
          inLocation: body.locationStamp || undefined,
          inEvidence: body.evidence || undefined,
        };
      } else {
        return jsonResponse({
          valid: true,
          status: 'ALREADY_RECORDED',
          serverNow,
          error: 'Shift IN/OUT attendance is already completed for today.',
        });
      }

      // Increment punch counter cleanly on the active link
      const updatedLinks = links.map((l) =>
        l.token === activeLink.token
          ? {
              ...l,
              punchCount: Number(l.punchCount || 0) + 1,
              lastPunchAt: new Date(serverNow).toISOString(),
            }
          : l
      );

      if (source === 'portal_state') {
        await adminClient
          .from('pk_portal_state')
          .upsert(
            {
              key: 'hr_setting_pk_hr_attendance_links',
              data: updatedLinks,
              updated_at: new Date(serverNow).toISOString(),
              updated_by: 'Temp Camera Link',
            },
            { onConflict: 'key' }
          );
      } else {
        await adminClient
          .from('pk_hr_settings')
          .upsert(
            {
              key: 'pk_hr_attendance_links',
              plant: activeLink.plant || 'ALL',
              setting_type: 'ATTENDANCE_LINKS',
              data: updatedLinks,
              updated_at: new Date(serverNow).toISOString(),
              updated_by: 'Temp Camera Link',
            },
            { onConflict: 'key' }
          );
      }

      return jsonResponse({
        valid: true,
        status: 'RECORDED',
        serverNow,
        record: savedRecord,
      });
    }

    return jsonResponse({ valid: false, status: 'INVALID', error: 'Unknown action.' }, 400);
  } catch (err) {
    return jsonResponse(
      { valid: false, status: 'ERROR', error: err instanceof Error ? err.message : 'Unexpected server error.' },
      500
    );
  }
});
