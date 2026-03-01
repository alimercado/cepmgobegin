import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

        if (!supabaseServiceKey) {
            throw new Error('Configuração de servidor incompleta (Missing Service Key).');
        }

        // ── Admin client (bypasses RLS, no rate-limit issues) ──────────────────
        const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
            auth: { autoRefreshToken: false, persistSession: false },
        });

        // ── Verificar se o chamador é admin ou monitor ─────────────────────────
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return new Response(
                JSON.stringify({ error: 'Não autorizado.' }),
                { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // Validate caller's session
        const callerClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
            global: { headers: { Authorization: authHeader } },
            auth: { autoRefreshToken: false, persistSession: false },
        });

        const { data: { user: callerUser }, error: callerError } = await callerClient.auth.getUser();
        if (callerError || !callerUser) {
            return new Response(
                JSON.stringify({ error: 'Sessão inválida.' }),
                { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // Check role: admin or monitor
        const { data: rolesData } = await supabaseAdmin
            .from('user_roles')
            .select('role')
            .eq('user_id', callerUser.id);

        const roles = (rolesData || []).map((r: any) => r.role.toLowerCase());
        if (!roles.includes('admin') && !roles.includes('monitor')) {
            return new Response(
                JSON.stringify({ error: 'Acesso negado. Apenas admin ou monitor podem cadastrar professores.' }),
                { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // ── Parse request body ─────────────────────────────────────────────────
        const { email, password, nome, turmas, tenant_id } = await req.json();

        if (!email || !password || !nome) {
            return new Response(
                JSON.stringify({ error: 'email, password e nome são obrigatórios.' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        if (password.length < 6) {
            return new Response(
                JSON.stringify({ error: 'A senha deve ter pelo menos 6 caracteres.' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // ── 1. Criar usuário no Auth (sem rate-limit, com email confirmado) ─────
        const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
            email: email.trim().toLowerCase(),
            password,
            email_confirm: true,
            user_metadata: { nome: nome.trim() },
        });

        if (authError) {
            const msg = authError.message || '';
            if (msg.includes('already registered') || (authError as any).status === 422) {
                return new Response(
                    JSON.stringify({ error: 'Já existe um usuário cadastrado com este email.' }),
                    { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                );
            }
            throw authError;
        }

        const userId = authData.user.id;

        try {
            // ── 2. Inserir perfil ──────────────────────────────────────────────
            const { error: profileError } = await supabaseAdmin
                .from('profiles')
                .upsert({
                    id: userId,
                    email: email.trim().toLowerCase(),
                    nome: nome.trim(),
                });
            if (profileError) throw new Error(`Erro ao criar perfil: ${profileError.message}`);

            // ── 3. Inserir role 'professor' ────────────────────────────────────
            const roleRow: any = { user_id: userId, role: 'professor' };
            if (tenant_id) roleRow.tenant_id = tenant_id;

            const { error: roleError } = await supabaseAdmin
                .from('user_roles')
                .insert(roleRow);
            if (roleError) throw new Error(`Erro ao atribuir role: ${roleError.message}`);

            // ── 4. Inserir registro em professores ─────────────────────────────
            const profRow: any = { user_id: userId, nome: nome.trim(), ativo: true };
            if (tenant_id) profRow.tenant_id = tenant_id;

            const { data: profData, error: profError } = await supabaseAdmin
                .from('professores')
                .insert(profRow)
                .select('id')
                .single();
            if (profError) throw new Error(`Erro ao criar professor: ${profError.message}`);

            // ── 5. Vincular turmas ─────────────────────────────────────────────
            const turmaArray: string[] = Array.isArray(turmas) ? turmas : [];
            if (turmaArray.length > 0 && profData?.id) {
                const ptRows = turmaArray.map((turmaId: string) => ({
                    professor_id: profData.id,
                    turma_id: turmaId,
                }));
                const { error: ptError } = await supabaseAdmin
                    .from('professor_turmas')
                    .insert(ptRows);
                if (ptError) throw new Error(`Erro ao vincular turmas: ${ptError.message}`);
            }

            // ── Sucesso ────────────────────────────────────────────────────────
            return new Response(
                JSON.stringify({ success: true, professor_id: profData?.id, user_id: userId }),
                { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );

        } catch (innerError: any) {
            // Rollback: remove auth user if any step fails
            console.error('Erro detectado após criar Auth user. Iniciando rollback...', innerError);
            await supabaseAdmin.auth.admin.deleteUser(userId);
            throw innerError;
        }

    } catch (error: any) {
        console.error('Erro na Edge Function create-teacher-admin:', error);
        return new Response(
            JSON.stringify({ error: error.message || 'Falha interna no servidor.' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
});
