import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'https://jkiutlcxlvrbpalnwlyg.supabase.co',
  'sb_publishable_WLe7i_O19DLwhbbW3Z-erw_f395wBZx'
)

async function test() {
  const { data: existing, error: err1 } = await supabase.from('cursos').select('*')
  console.log('Existing:', existing, 'Err:', err1)

  const cursos = [
    { sigla: 'PB', nome: 'Bombeiro', cor: 'azul' },
    { sigla: 'PF', nome: 'Fiscal', cor: 'vermelho' },
    { sigla: 'PT', nome: 'Piloto', cor: 'preto' }
  ]

  for (const c of cursos) {
    const { data, error } = await supabase.from('cursos').upsert(c, { onConflict: 'sigla' }).select()
    console.log('Upsert', c.sigla, 'Data:', data, 'Err:', error?.message)
  }
}

test()
