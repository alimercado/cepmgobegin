-- NÃO ALTERAR TABELAS EXISTENTES
-- NÃO APAGAR NADA
-- NÃO REFATORAR NADA
-- APENAS CRIAR SUPORTE AO PORTAL DO PROFESSOR

create table if not exists aluno_eventos_pedagogicos (
  id uuid primary key default gen_random_uuid(),

  tenant_id uuid not null,
  aluno_id uuid not null,
  turma_id uuid,

  tipo text not null,
  descricao text,

  professor_id uuid,
  status text default 'PENDENTE',

  created_at timestamp default now()
);

create or replace function auto_set_professor_pedagogico()
returns trigger
language plpgsql
as $$
begin
  if new.professor_id is null then
    new.professor_id := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_auto_professor_pedagogico
on aluno_eventos_pedagogicos;

create trigger trg_auto_professor_pedagogico
before insert on aluno_eventos_pedagogicos
for each row
execute function auto_set_professor_pedagogico();

drop policy if exists "professor pode inserir pedagogico"
on aluno_eventos_pedagogicos;

create policy "professor pode inserir pedagogico"
on aluno_eventos_pedagogicos
for insert
to authenticated
with check (auth.uid() is not null);
