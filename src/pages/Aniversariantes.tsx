import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { format, startOfWeek, endOfWeek } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Cake } from 'lucide-react';
import { motion } from 'framer-motion';

export default function Aniversariantes() {
  const [aniversariantes, setAniversariantes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAniversariantes = async () => {
      const hoje = new Date();
      const inicio = startOfWeek(hoje, { weekStartsOn: 0 });
      const fim = endOfWeek(hoje, { weekStartsOn: 0 });

      const { data } = await supabase.from('alunos').select('*').eq('arquivado', false);

      const lista = data?.filter(a => {
        if (!a.data_nascimento) return false;
        // Parse YYYY-MM-DD manually to avoid timezone issues
        const parts = a.data_nascimento.split('-');
        const mes = parseInt(parts[1], 10) - 1; // Month is 0-indexed
        const dia = parseInt(parts[2], 10);

        // Create date in local time for current year
        const aniv = new Date(hoje.getFullYear(), mes, dia);
        return aniv >= inicio && aniv <= fim;
      }).sort((a, b) => {
        const ag = a.data_nascimento.split('-');
        const bg = b.data_nascimento.split('-');
        // Compare month then day
        const mA = parseInt(ag[1], 10);
        const mB = parseInt(bg[1], 10);
        if (mA !== mB) return mA - mB;
        return parseInt(ag[2], 10) - parseInt(bg[2], 10);
      }) || [];

      setAniversariantes(lista);
      setLoading(false);
    };
    fetchAniversariantes();
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-serif font-bold">Aniversariantes da Semana</h1>
      {aniversariantes.length === 0 ? (
        <div className="card-military p-8 text-center">
          <Cake className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
          <p className="text-muted-foreground">Nenhum aniversariante esta semana</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {aniversariantes.map((a, i) => {
            // Display DD/MM directly from string YYYY-MM-DD
            const [ano, mes, dia] = a.data_nascimento.split('-');
            const dataExibicao = `${dia}/${mes}`;

            return (
              <motion.div key={a.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.1 }} className="card-military p-4 text-center">
                <Cake className="h-8 w-8 mx-auto text-gold mb-2" />
                <h3 className="font-semibold">{a.nome}</h3>
                <p className="text-gold font-bold">{dataExibicao}</p>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
