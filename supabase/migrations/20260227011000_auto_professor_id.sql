alter table aluno_eventos_disciplinares
add column if not exists professor_id uuid;

create or replace function auto_set_professor_id()
returns trigger
language plpgsql
as $$
begin
  new.professor_id := auth.uid();
  return new;
end;
$$;

drop trigger if exists trg_auto_professor_id
on aluno_eventos_disciplinares;

create trigger trg_auto_professor_id
before insert on aluno_eventos_disciplinares
for each row
execute function auto_set_professor_id();

drop policy if exists "professor_insert_evento"
on aluno_eventos_disciplinares;

create policy "professor_insert_evento"
on aluno_eventos_disciplinares
for insert
to authenticated
with check (auth.uid() is not null);
