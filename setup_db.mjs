import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
    'https://jkiutlcxlvrbpalnwlyg.supabase.co',
    'sb_publishable_WLe7i_O19DLwhbbW3Z-erw_f395wBZx'
)

async function setup() {
    const { data: ext } = await supabase.from('cursos').select('unidade_id').limit(1).single()
    const unidade_id = ext?.unidade_id

    if (!unidade_id) {
        console.error("No unidade_id found to attach")
        return
    }

    const cursos = [
        { sigla: 'PB', nome: 'Bombeiro', cor: 'azul', ativo: true, unidade_id },
        { sigla: 'PF', nome: 'Fiscal', cor: 'vermelho', ativo: true, unidade_id },
        { sigla: 'PT', nome: 'Piloto', cor: 'preto', ativo: true, unidade_id }
    ]

    for (const c of cursos) {
        const { data: existing } = await supabase.from('cursos').select('id').eq('sigla', c.sigla).single()
        if (!existing) {
            const { error } = await supabase.from('cursos').insert(c)
            if (error) console.error("Error inserting", c.sigla, error)
            else console.log("Inserted", c.sigla)
        } else {
            console.log("Already exists:", c.sigla)
        }
    }
}

setup()
