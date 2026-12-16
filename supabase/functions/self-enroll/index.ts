import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface SelfEnrollPayload {
  action?: 'enroll' | 'check_duplicate';
  descriptor?: number[];
  name?: string;
  designation?: string;
  department?: string;
  shift?: string;
  phone?: string;
  email?: string;
  joinDate?: string;
  plant?: string;
  avatarUrl?: string;
  faceDescriptors?: number[][];
  embeddingDimensions?: number;
  wearsGlasses?: boolean;
}

function decodeBase64ToUint8Array(base64Data: string): Uint8Array {
  const binary = atob(base64Data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function uploadAvatarToStaffAvatarsBucket(
  adminClient: ReturnType<typeof createClient>,
  employeeId: string,
  rawAvatar: string
): Promise<string> {
  if (rawAvatar.includes('/storage/v1/object/public/staff-avatars/')) {
    return rawAvatar;
  }

  const dataMatch = rawAvatar.match(/^data:(image\/(?:webp|jpeg|jpg|png));base64,(.+)$/i);
  if (!dataMatch) {
    throw new Error('Invalid profile photo format. Expected WebP/JPEG/PNG data URL.');
  }

  const rawMime = dataMatch[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/jpeg' ? 'jpg' : 'webp';
  const bytes = decodeBase64ToUint8Array(dataMatch[2]);

  const bucketName = 'staff-avatars';
  const { data: existingBucket } = await adminClient.storage.getBucket(bucketName);
  if (!existingBucket) {
    await adminClient.storage.createBucket(bucketName, { public: true });
  }

  const safeEmpId = employeeId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const objectPath = `employees/${safeEmpId}/avatar-${Date.now()}.${ext}`;
  const { error: uploadErr } = await adminClient.storage
    .from(bucketName)
    .upload(objectPath, bytes, { contentType: mimeType, upsert: true });

  if (uploadErr) {
    throw new Error(uploadErr.message || 'Failed to upload profile photo to Supabase Storage.');
  }

  const { data: pub } = adminClient.storage.from(bucketName).getPublicUrl(objectPath);
  if (!pub?.publicUrl) {
    throw new Error('Failed to obtain public URL from Supabase Storage.');
  }
  return pub.publicUrl;
}

function euclideanDistance(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) {
    return 999;
  }
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const diff = Number(a[i]) - Number(b[i]);
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

interface EnrolledCandidate {
  id: string;
  name: string;
  designation: string;
  department: string;
  plant: string;
  faceDescriptors: number[][];
}

async function loadActiveFaceCandidates(
  adminClient: ReturnType<typeof createClient>
): Promise<{ candidates: EnrolledCandidate[]; maxEmployeeNum: number }> {
  const { data: existingRows, error: fetchErr } = await adminClient
    .from('pk_employees')
    .select('id, name, designation, department, plant, face_descriptors, is_active');

  if (fetchErr) {
    throw new Error(fetchErr.message);
  }

  const byId = new Map<string, EnrolledCandidate>();
  let maxNum = 100;

  const trackRow = (
    idRaw: unknown,
    nameRaw: unknown,
    desigRaw: unknown,
    deptRaw: unknown,
    plantRaw: unknown,
    vecsRaw: unknown,
    activeFlag: boolean
  ) => {
    const id = String(idRaw || '').trim();
    if (!id) return;
    const m = id.match(/PK-EMP-(\d+)/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
    if (!activeFlag) return;
    const vecs = Array.isArray(vecsRaw) ? (vecsRaw as number[][]) : [];
    byId.set(id, {
      id,
      name: String(nameRaw || 'Staff'),
      designation: String(desigRaw || 'Staff'),
      department: String(deptRaw || 'Operations'),
      plant: String(plantRaw || 'Haridwar'),
      faceDescriptors: vecs,
    });
  };

  for (const row of Array.isArray(existingRows) ? existingRows : []) {
    trackRow(
      row?.id,
      row?.name,
      row?.designation,
      row?.department,
      row?.plant,
      row?.face_descriptors,
      row?.is_active !== false
    );
  }

  // Fallback check on pk_hr_employees in pk_portal_state in case any staff were enrolled via state mode
  const { data: stateRow } = await adminClient
    .from('pk_portal_state')
    .select('data')
    .eq('key', 'pk_hr_employees')
    .maybeSingle();
  if (stateRow && Array.isArray(stateRow.data)) {
    for (const emp of stateRow.data as Array<Record<string, unknown>>) {
      const empId = String(emp?.id || '').trim();
      if (!empId || byId.has(empId)) continue;
      trackRow(
        empId,
        emp?.name,
        emp?.designation || emp?.role,
        emp?.department,
        emp?.plant,
        emp?.faceDescriptors,
        emp?.status !== 'INACTIVE' && emp?.isActive !== false
      );
    }
  }

  return { candidates: Array.from(byId.values()), maxEmployeeNum: maxNum };
}

function findMatchingEmployee(
  probeVec: number[],
  candidates: EnrolledCandidate[],
  threshold = 0.58
): { matched: EnrolledCandidate; distance: number } | null {
  let closestDist = 999;
  let closestEmp: EnrolledCandidate | null = null;

  for (const emp of candidates) {
    for (const vec of emp.faceDescriptors) {
      if (vec.length !== probeVec.length) continue;
      const d = euclideanDistance(probeVec, vec);
      const effectiveThreshold = probeVec.length === 128 ? Math.min(threshold, 0.45) : threshold;
      if (d <= effectiveThreshold && d < closestDist) {
        closestDist = d;
        closestEmp = emp;
      }
    }
  }

  return closestEmp ? { matched: closestEmp, distance: closestDist } : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: 'Server configuration missing' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json().catch(() => null)) as SelfEnrollPayload | null;
    if (!body) {
      return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (body.action === 'check_duplicate') {
      const probeVec = Array.isArray(body.descriptor) ? body.descriptor : [];
      if (probeVec.length === 0) {
        return new Response(JSON.stringify({ isDuplicate: false }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { candidates } = await loadActiveFaceCandidates(adminClient);
      const hit = findMatchingEmployee(probeVec, candidates, 0.58);
      if (hit) {
        return new Response(
          JSON.stringify({
            isDuplicate: true,
            duplicateEmployeeId: hit.matched.id,
            duplicateEmployeeName: hit.matched.name,
            duplicateDesignation: hit.matched.designation,
            duplicateDepartment: hit.matched.department,
            distance: hit.distance,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ isDuplicate: false }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const name = (body.name || '').trim();
    const designation = (body.designation || '').trim();
    const department = (body.department || 'Liquid Coating').trim();
    const shift = (body.shift || 'General (09:00 - 18:00)').trim();
    const phone = (body.phone || '').trim();
    const email = (body.email || '').trim();
    const joinDate = (body.joinDate || new Date().toISOString().split('T')[0]).trim();
    const plant = (body.plant || 'Haridwar').trim();
    const avatarUrl = (body.avatarUrl || '').trim();
    const descriptors = Array.isArray(body.faceDescriptors) ? body.faceDescriptors : [];

    if (!name || !designation) {
      return new Response(JSON.stringify({ error: 'Name and Designation are required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (
      !avatarUrl.startsWith('data:image/') &&
      !avatarUrl.includes('/storage/v1/object/public/staff-avatars/')
    ) {
      return new Response(
        JSON.stringify({ error: 'Valid profile photo is required before saving to Supabase.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (descriptors.length === 0 || !Array.isArray(descriptors[0])) {
      return new Response(JSON.stringify({ error: 'Face biometric capture is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { candidates, maxEmployeeNum } = await loadActiveFaceCandidates(adminClient);
    const probeVec = descriptors[0];

    // Server-side duplicate face guard (calibrated 0.58 threshold for 512-D ArcFace)
    const dupHit = findMatchingEmployee(probeVec, candidates, 0.58);
    if (dupHit) {
      return new Response(
        JSON.stringify({
          error: `Duplicate face detected! Already registered under ${dupHit.matched.name} (${dupHit.matched.id}). Please contact HR.`,
          duplicateEmployeeId: dupHit.matched.id,
          duplicateEmployeeName: dupHit.matched.name,
        }),
        { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const newId = `PK-EMP-${String(maxEmployeeNum + 1).padStart(4, '0')}`;
    const embeddingDimensions = probeVec.length === 512 ? 512 : 128;
    const storedAvatarUrl = await uploadAvatarToStaffAvatarsBucket(adminClient, newId, avatarUrl);

    const dbRow = {
      id: newId,
      name,
      role: designation,
      designation,
      department,
      shift,
      phone,
      email,
      join_date: joinDate,
      plant,
      avatar_url: storedAvatarUrl,
      face_enrolled: true,
      face_descriptors: descriptors,
      embedding_dimensions: embeddingDimensions,
      wears_glasses: Boolean(body.wearsGlasses),
      status: 'ACTIVE',
      is_active: true,
      daily_rate: 750,
      is_ot_eligible: true,
      updated_at: new Date().toISOString(),
    };

    const { error: insertErr } = await adminClient
      .from('pk_employees')
      .upsert(dbRow, { onConflict: 'id' });

    if (insertErr) {
      return new Response(JSON.stringify({ error: insertErr.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        employee: {
          id: newId,
          name,
          designation,
          department,
          shift,
          plant,
          avatarUrl: storedAvatarUrl,
          joinDate,
        },
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
