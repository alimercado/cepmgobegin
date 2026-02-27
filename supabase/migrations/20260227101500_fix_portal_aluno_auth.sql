-- Atualizar RPC para autenticar diretamente pela tabela alunos
-- Sem alterar auth.users, sem criar sessão, sem alterar login existente
CREATE OR REPLACE FUNCTION public.portal_pais_get_dashboard(
  p_matricula TEXT,
  p_nascimento TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_aluno_id UUID;
  v_aluno JSON;
  v_anotacoes JSON;
  v_elogios JSON;
  v_faltas JSON;
  v_agenda JSON;
  v_manual_url TEXT;
  v_data_nasc DATE;
BEGIN
  -- Converter entrada de data para DATE
  -- Aceita tanto YYYY-MM-DD (ISO) quanto DD/MM/YYYY
  BEGIN
    IF p_nascimento ~ '^\d{4}-\d{2}-\d{2}$' THEN
      v_data_nasc := p_nascimento::DATE;
    ELSIF p_nascimento ~ '^\d{2}/\d{2}/\d{4}$' THEN
      v_data_nasc := TO_DATE(p_nascimento, 'DD/MM/YYYY');
    ELSE
      RETURN json_build_object('error', 'Formato de data inválido');
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object('error', 'Data de nascimento inválida');
  END;

  -- Validar diretamente na tabela alunos (sem auth.users)
  SELECT a.id INTO v_aluno_id
  FROM alunos a
  WHERE a.matricula = p_matricula
    AND a.data_nascimento = v_data_nasc
    AND a.arquivado = false
  LIMIT 1;

  -- Se não encontrou, retornar erro
  IF v_aluno_id IS NULL THEN
    RETURN json_build_object('error', 'Matrícula ou data de nascimento incorreta');
  END IF;

  -- Atualizar ultimo_acesso em pais_alunos se existir registro
  UPDATE pais_alunos
  SET ultimo_acesso = NOW()
  WHERE aluno_id = v_aluno_id;

  -- Buscar dados do aluno com turma
  SELECT json_build_object(
    'id', a.id,
    'nome', a.nome,
    'matricula', a.matricula,
    'turma', CASE WHEN t.id IS NOT NULL THEN json_build_object('nome', t.nome, 'ano_letivo', t.ano_letivo) ELSE NULL END,
    'nota_disciplinar', COALESCE(a.nota_disciplinar, 8.00),
    'foto_url', a.foto_url,
    'consentimento_imagem', COALESCE(a.consentimento_imagem, false)
  ) INTO v_aluno
  FROM alunos a
  LEFT JOIN turmas t ON a.turma_id = t.id
  WHERE a.id = v_aluno_id;

  -- Buscar anotações
  SELECT COALESCE(json_agg(json_build_object(
    'id', an.id,
    'tipo', an.tipo,
    'descricao', an.descricao,
    'created_at', an.created_at
  ) ORDER BY an.created_at DESC), '[]'::json) INTO v_anotacoes
  FROM anotacoes an
  WHERE an.aluno_id = v_aluno_id;

  -- Buscar elogios
  SELECT COALESCE(json_agg(json_build_object(
    'id', e.id,
    'tipo', e.tipo,
    'descricao', e.descricao,
    'created_at', e.created_at
  ) ORDER BY e.created_at DESC), '[]'::json) INTO v_elogios
  FROM elogios e
  WHERE e.aluno_id = v_aluno_id;

  -- Buscar faltas
  SELECT COALESCE(json_agg(json_build_object(
    'id', f.id,
    'motivo', f.motivo,
    'detalhes', f.detalhes,
    'created_at', f.created_at,
    'data_inicio', f.data_inicio,
    'data_fim', f.data_fim
  ) ORDER BY f.created_at DESC), '[]'::json) INTO v_faltas
  FROM faltas f
  WHERE f.aluno_id = v_aluno_id;

  -- Buscar próximos eventos da agenda
  SELECT COALESCE(json_agg(json_build_object(
    'id', ag.id,
    'titulo', ag.titulo,
    'descricao', ag.descricao,
    'data_evento', ag.data_evento,
    'imagem_url', ag.imagem_url
  ) ORDER BY ag.data_evento ASC), '[]'::json) INTO v_agenda
  FROM agenda ag
  WHERE ag.data_evento >= CURRENT_DATE;

  -- Buscar URL do manual mais recente
  SELECT m.url INTO v_manual_url
  FROM manuais m
  ORDER BY m.uploaded_at DESC
  LIMIT 1;

  -- Retornar dados completos do dashboard
  RETURN json_build_object(
    'aluno', v_aluno,
    'anotacoes', v_anotacoes,
    'elogios', v_elogios,
    'faltas', v_faltas,
    'agenda', v_agenda,
    'manual_url', v_manual_url
  );
END;
$$;
