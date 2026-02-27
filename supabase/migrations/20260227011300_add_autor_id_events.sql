DO $$ 
BEGIN

IF NOT EXISTS (
  SELECT 1
  FROM information_schema.columns
  WHERE table_name = 'aluno_eventos_disciplinares'
  AND column_name = 'autor_id'
) THEN

  ALTER TABLE aluno_eventos_disciplinares
  ADD COLUMN autor_id uuid;

END IF;

END $$;

create or replace function auto_set_autor_evento()
returns trigger
language plpgsql
as $$
begin

  -- quem estiver logado vira o autor
  if new.autor_id is null then
    new.autor_id := auth.uid();
  end if;

  -- mantém compatibilidade com professor_id
  if new.professor_id is null then
    new.professor_id := auth.uid();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_auto_autor_evento
on aluno_eventos_disciplinares;

create trigger trg_auto_autor_evento
before insert on aluno_eventos_disciplinares
for each row
execute function auto_set_autor_evento();
