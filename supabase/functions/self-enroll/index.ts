import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface SelfEnrollPayload {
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

    if (!avatarUrl.startsWith('https://res.cloudinary.com/')) {
      return new Response(
        JSON.stringify({ error: 'Profile photo must be uploaded to Cloudinary before saving.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (descriptors.length === 0 || !Array.isArray(descriptors[0])) {
      return new Response(JSON.stringify({ error: 'Face biometric capture is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: existingRows, error: fetchErr } = await adminClient
      .from('pk_employees')
      .select('id, name, face_descriptors, is_active');

    if (fetchErr) {
      return new Response(JSON.stringify({ error: fetchErr.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const existingList = Array.isArray(existingRows) ? existingRows : [];
    const probeVec = descriptors[0];

    // Server-side duplicate face guard (strict < 0.35 Euclidean threshold)
    for (const row of existingList) {
      if (row?.is_active === false) continue;
      const vecs = Array.isArray(row?.face_descriptors) ? (row.face_descriptors as number[][]) : [];
      for (const vec of vecs) {
        if (euclideanDistance(probeVec, vec) < 0.35) {
          return new Response(
            JSON.stringify({
              error: `Duplicate face detected! Already registered under ${row.name} (${row.id}). Please contact HR.`,
              duplicateEmployeeId: row.id,
              duplicateEmployeeName: row.name,
            }),
            { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
    }

    let maxNum = 100;
    for (const row of existingList) {
      const m = String(row?.id || '').match(/PK-EMP-(\d+)/i);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!isNaN(n) && n > maxNum) maxNum = n;
      }
    }
    const newId = `PK-EMP-${String(maxNum + 1).padStart(4, '0')}`;
    const embeddingDimensions = probeVec.length === 512 ? 512 : 128;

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
      avatar_url: avatarUrl,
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
          avatarUrl,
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
