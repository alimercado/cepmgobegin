-- Migração para implementar sistema de roles na tabela profiles existente

-- 1. Garantir que as colunas existam e ajustar restrições
DO $$ 
BEGIN 
  -- Adiciona role se não existir
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'role') THEN
    ALTER TABLE public.profiles ADD COLUMN role TEXT NOT NULL DEFAULT 'user';
  END IF;

  -- Adiciona updated_at se não existir
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'updated_at') THEN
    ALTER TABLE public.profiles ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
  END IF;

  -- Torna email e nome opcionais para não quebrar o trigger handle_new_user
  ALTER TABLE public.profiles ALTER COLUMN email DROP NOT NULL;
  ALTER TABLE public.profiles ALTER COLUMN nome DROP NOT NULL;
END $$;

-- 2. Ativar RLS (já deve estar, mas garante)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 3. Políticas
-- Remove políticas antigas conflitantes se necessário
DROP POLICY IF EXISTS "Profiles são visíveis para autenticados" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem atualizar próprio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Admins podem criar profiles" ON public.profiles;
DROP POLICY IF EXISTS "Usuário pode ver próprio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Admin pode ver todos" ON public.profiles;
DROP POLICY IF EXISTS "Sistema pode inserir" ON public.profiles;
DROP POLICY IF EXISTS "Users or admins can insert profiles" ON public.profiles;

-- Usuário pode ver próprio perfil
CREATE POLICY "Usuário pode ver próprio perfil"
ON public.profiles
FOR SELECT
USING (auth.uid() = id);

-- Admin pode ver todos
CREATE POLICY "Admin pode ver todos"
ON public.profiles
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
    AND role = 'admin'
  )
);

-- Permitir inserção via sistema (trigger)
CREATE POLICY "Sistema pode inserir"
ON public.profiles
FOR INSERT
WITH CHECK (true);

-- 4. Função que cria perfil automático corrigida (usando ON CONFLICT para evitar erros com signUp manual)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role)
  VALUES (new.id, new.email, 'user')
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$;

-- 5. Criar trigger no auth
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();

-- 6. Função para promover usuário a admin
CREATE OR REPLACE FUNCTION public.set_user_admin(user_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER -- Adicionado para garantir que possa ser executado
AS $$
BEGIN
  UPDATE public.profiles
  SET role = 'admin',
      updated_at = now()
  WHERE id = user_id;
END;
$$;
