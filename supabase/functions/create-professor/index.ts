/**
 * Edge Function: create-professor
 * ─────────────────────────────────────────────────────────────────
 * Cria um professor no Supabase Auth + banco de dados.
 * Chamada apenas por Admin / Monitor.
 *
 * Body esperado (JSON):
 *   nome      string   - Nome do professor (obrigatório)
 *   email     string   - Email real para o login (obrigatório)
 *   password  string   - Senha provisória, mín. 6 chars (obrigatório)
 *   turmas    string[] - IDs de turmas a vincular (opcional)
 *   tenant_id string   - ID da escola (opcional)
 * ─────────────────────────────────────────────────────────────────
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

        if (!supabaseServiceKey) {
            throw new Error('Configuração de servidor incompleta (sem Service Key).');
        }

        // Cliente admin (service role) — sem rate-limit, sem confirmação de email
        const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
            auth: { autoRefreshToken: false, persistSession: false },
        });

        // ── Verificar autorização do chamador ────────────────────────────────────
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return new Response(
                JSON.stringify({ error: 'Não autorizado.' }),
                { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
            global: { headers: { Authorization: authHeader } },
            auth: { autoRefreshToken: false, persistSession: false },
        });

        const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
        if (callerError || !caller) {
            return new Response(
                JSON.stringify({ error: 'Sessão inválida. Faça login novamente.' }),
                { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        const { data: rolesData } = await supabaseAdmin
            .from('user_roles').select('role').eq('user_id', caller.id);

        const roles = (rolesData || []).map((r: any) => r.role.toLowerCase());
        if (!roles.includes('admin') && !roles.includes('monitor')) {
            return new Response(
                JSON.stringify({ error: 'Acesso negado. Apenas Admin ou Monitor.' }),
                { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        // ── Parse do body ─────────────────────────────────────────────────────────
        let body: any = {};
        try {
            body = await req.json();
        } catch {
            return new Response(
                JSON.stringify({ error: 'Body inválido.' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        const { nome, email, password, turmas, tenant_id } = body;

        // Validações obrigatórias
        if (!nome?.trim() || !email?.trim() || !password) {
            return new Response(
                JSON.stringify({ error: 'Nome, Email e Senha são obrigatórios.' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }
        if (password.length < 6) {
            return new Response(
                JSON.stringify({ error: 'A senha deve ter pelo menos 6 caracteres.' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        const cleanEmail = email.trim().toLowerCase();

        console.log(`[create-professor] Criando professor "${nome}" com email: ${cleanEmail}`);

        // ── 1. Criar no Auth ──────────────────────────────────────────────────────
        const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
            email: cleanEmail,
            password,
            email_confirm: true,      // sem verificação de email
            user_metadata: { nome: nome.trim() },
        });

        if (authError) {
            const msg = authError.message || '';
            console.error('[create-professor] authError:', authError);

            if (msg.toLowerCase().includes('already registered') ||
                msg.toLowerCase().includes('already been registered')) {
                return new Response(
                    JSON.stringify({ error: `E-mail já cadastrado.` }),
                    { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                );
            }
            throw new Error(`Erro ao criar usuário no Auth: ${msg}`);
        }

        const userId = authData.user.id;
        console.log(`[create-professor] Auth user criado: ${userId}`);

        // ── Passos com rollback em caso de falha ──────────────────────────────────
        try {
            // 2. Profile
            const { error: profileError } = await supabaseAdmin
                .from('profiles')
                .upsert({ id: userId, email: cleanEmail, nome: nome.trim() });
            if (profileError) throw new Error(`Erro ao criar perfil: ${profileError.message}`);

            // 3. Role
            const { error: roleError } = await supabaseAdmin
                .from('user_roles')
                .insert({ user_id: userId, role: 'professor', tenant_id });
            if (roleError && !roleError.message?.includes('duplicate')) {
                throw new Error(`Erro ao atribuir role: ${roleError.message}`);
            }

            // 4. Tabela professores
            const { data: profData, error: profError } = await supabaseAdmin
                .from('professores')
                .insert({ user_id: userId, nome: nome.trim(), email: cleanEmail, ativo: true, tenant_id })
                .select('id')
                .single();
            if (profError) throw new Error(`Erro ao criar professor: ${profError.message}`);

            // 5. Turmas
            const turmaArray: string[] = Array.isArray(turmas) ? turmas : [];
            if (turmaArray.length > 0 && profData?.id) {
                const ptRows = turmaArray.map((turmaId: string) => ({
                    professor_id: profData.id,
                    turma_id: turmaId,
                }));
                const { error: ptError } = await supabaseAdmin.from('professor_turmas').insert(ptRows);
                if (ptError) throw new Error(`Erro ao vincular turmas: ${ptError.message}`);
            }

            console.log(`[create-professor] Professor criado com sucesso. professor_id=${profData?.id}`);

            return new Response(
                JSON.stringify({
                    success: true,
                    professor_id: profData?.id,
                    user_id: userId,
                    email: cleanEmail,
                }),
                { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );

        } catch (innerError: any) {
            // Rollback: exclui o usuário do Auth para não deixar órfão
            console.error('[create-professor] Erro após criar Auth, fazendo rollback:', innerError.message);
            await supabaseAdmin.auth.admin.deleteUser(userId);
            throw innerError;
        }

    } catch (error: any) {
        console.error('[create-professor] Erro geral:', error.message || error);
        return new Response(
            JSON.stringify({ error: error.message || 'Falha interna no servidor.' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
});
