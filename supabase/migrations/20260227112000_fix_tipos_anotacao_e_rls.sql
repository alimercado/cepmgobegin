-- ==========================================================
-- MIGRATION: Garantir tipos_anotacao e colunas tipo_id
-- Sem alterar estrutura existente, apenas adicionar se ausente
-- ==========================================================

-- Criar tabela tipos_anotacao se não existir
CREATE TABLE IF NOT EXISTS public.tipos_anotacao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  categoria TEXT,
  peso_base DECIMAL(5,2) DEFAULT 0,
  acumula BOOLEAN DEFAULT false,
  tenant_id UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Habilitar RLS
ALTER TABLE public.tipos_anotacao ENABLE ROW LEVEL SECURITY;

-- Política de leitura para autenticados
DROP POLICY IF EXISTS "Authenticated read tipos_anotacao" ON public.tipos_anotacao;
CREATE POLICY "Authenticated read tipos_anotacao"
ON public.tipos_anotacao FOR SELECT
USING (auth.role() = 'authenticated');

-- Política de escrita para admin
DROP POLICY IF EXISTS "Admins manage tipos_anotacao" ON public.tipos_anotacao;
CREATE POLICY "Admins manage tipos_anotacao"
ON public.tipos_anotacao FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Inserir tipos padrão se tabela estiver vazia
INSERT INTO public.tipos_anotacao (nome, categoria, peso_base, acumula)
SELECT * FROM (VALUES
  ('Elogio por Comportamento', 'elogio', 0.20, false),
  ('Elogio por Desempenho', 'elogio', 0.20, false),
  ('Elogio por Liderança', 'elogio', 0.30, false),
  ('Leve', 'anotacao', -0.10, true),
  ('Média', 'anotacao', -0.20, true),
  ('Grave', 'anotacao', -0.50, false),
  ('Gravíssima', 'anotacao', -1.00, false)
) AS t(nome, categoria, peso_base, acumula)
WHERE NOT EXISTS (SELECT 1 FROM public.tipos_anotacao LIMIT 1);

-- Adicionar coluna tipo_id em anotacoes se não existir
ALTER TABLE public.anotacoes
  ADD COLUMN IF NOT EXISTS tipo_id UUID REFERENCES public.tipos_anotacao(id),
  ADD COLUMN IF NOT EXISTS tenant_id UUID;

-- Adicionar coluna tipo_id em elogios se não existir
ALTER TABLE public.elogios
  ADD COLUMN IF NOT EXISTS tipo_id UUID REFERENCES public.tipos_anotacao(id),
  ADD COLUMN IF NOT EXISTS tenant_id UUID;

-- Adicionar coluna lancado_por em faltas se não existir
ALTER TABLE public.faltas ADD COLUMN IF NOT EXISTS tenant_id UUID;

-- Garantir que admins e monitores podem inserir anotacoes
DROP POLICY IF EXISTS "Admins or monitors insert anotacoes" ON public.anotacoes;
CREATE POLICY "Admins or monitors insert anotacoes"
ON public.anotacoes FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) OR
  has_role(auth.uid(), 'monitor'::app_role)
);

-- Garantir que admins e monitores podem inserir elogios
DROP POLICY IF EXISTS "Admins or monitors insert elogios" ON public.elogios;
CREATE POLICY "Admins or monitors insert elogios"
ON public.elogios FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) OR
  has_role(auth.uid(), 'monitor'::app_role)
);

-- Garantir que admins e monitores podem ler anotacoes
DROP POLICY IF EXISTS "Admins or monitors read anotacoes" ON public.anotacoes;
CREATE POLICY "Admins or monitors read anotacoes"
ON public.anotacoes FOR SELECT
USING (
  has_role(auth.uid(), 'admin'::app_role) OR
  has_role(auth.uid(), 'monitor'::app_role)
);

-- Garantir que admins e monitores podem ler elogios
DROP POLICY IF EXISTS "Admins or monitors read elogios" ON public.elogios;
CREATE POLICY "Admins or monitors read elogios"
ON public.elogios FOR SELECT
USING (
  has_role(auth.uid(), 'admin'::app_role) OR
  has_role(auth.uid(), 'monitor'::app_role)
);
