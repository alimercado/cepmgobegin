-- Função chamada após login do professor para vincular auth.uid() ao registro em professores
-- Busca professor pelo email do usuário autenticado e preenche user_id se ainda não vinculado
create or replace function vincular_professor_ao_login()
returns void
language plpgsql
security definer
as $$
begin
  update professores
  set user_id = auth.uid()
  where email = (select email from auth.users where id = auth.uid())
    and user_id is null
    and ativo = true;
end;
$$;

-- Permissão para usuários autenticados chamarem a função
grant execute on function vincular_professor_ao_login() to authenticated;
