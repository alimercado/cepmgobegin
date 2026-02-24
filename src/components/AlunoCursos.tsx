import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";

interface Curso {
    id: string;
    sigla: string;
    nome: string;
    cor: string;
    ativo: boolean;
}

interface AlunoCursosProps {
    alunoId: string;
}

export function AlunoCursos({ alunoId }: AlunoCursosProps) {
    const [cursos, setCursos] = useState<Curso[]>([]);
    const [vinculos, setVinculos] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();

    useEffect(() => {
        if (alunoId) {
            fetchData();
        }
    }, [alunoId]);

    const fetchData = async () => {
        const sb = supabase as any;
        setLoading(true);
        try {
            // 1. Busque todos os cursos ativos
            const { data: cursosData, error: cursosError } = await sb
                .from("cursos")
                .select("id, sigla, nome, cor, ativo")
                .eq("ativo", true)
                .order("nome");

            if (cursosError) throw cursosError;
            setCursos(cursosData || []);

            // 2. Busque os cursos que o aluno já participa
            const { data: vinculosData, error: vinculosError } = await sb
                .from("aluno_cursos")
                .select("curso_id")
                .eq("aluno_id", alunoId);

            if (vinculosError) throw vinculosError;
            setVinculos((vinculosData || []).map((v) => v.curso_id));
        } catch (error: any) {
            console.error("Erro ao buscar cursos:", error);
            toast({
                title: "Erro ao carregar os cursos",
                description: error.message,
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleToggle = async (cursoId: string, checked: boolean) => {
        const sb = supabase as any;
        try {
            if (checked) {
                // Atualização otimista
                setVinculos((prev) => [...prev, cursoId]);

                // Ao marcar, faça upsert na tabela (evita duplicidade e define status)
                const { error } = await sb
                    .from("aluno_cursos")
                    .upsert(
                        {
                            aluno_id: alunoId,
                            curso_id: cursoId,
                            status: "ativo"
                        },
                        { onConflict: 'aluno_id, curso_id' }
                    );

                if (error) throw error;
            } else {
                // Atualização otimista
                setVinculos((prev) => prev.filter((id) => id !== cursoId));

                // Ao desmarcar, remova da tabela
                const { error } = await sb
                    .from("aluno_cursos")
                    .delete()
                    .eq("aluno_id", alunoId)
                    .eq("curso_id", cursoId);

                if (error) throw error;
            }
        } catch (error: any) {
            console.error("Erro ao atualizar vínculo:", error);
            toast({
                title: "Erro ao atualizar o curso do aluno",
                description: error.message,
                variant: "destructive",
            });
            // Reverter alteração otimista em caso de erro
            fetchData();
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center p-6">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
        );
    }

    if (cursos.length === 0) {
        return (
            <div className="text-sm text-muted-foreground p-4">
                Nenhum curso ativo foi encontrado no sistema.
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <h3 className="text-lg font-medium text-foreground">Cursos do Aluno</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {cursos.map((curso) => (
                    <div
                        key={curso.id}
                        className="flex items-center space-x-3 border rounded-lg p-3 hover:border-accent transition-colors bg-card"
                    >
                        <Checkbox
                            id={`curso-${curso.id}`}
                            checked={vinculos.includes(curso.id)}
                            onCheckedChange={(checked) =>
                                handleToggle(curso.id, checked as boolean)
                            }
                        />
                        <Label
                            htmlFor={`curso-${curso.id}`}
                            className="flex items-center space-x-3 cursor-pointer flex-1"
                        >
                            {curso.cor && (
                                <div
                                    className="w-3 h-3 rounded-full shrink-0"
                                    style={{ backgroundColor: curso.cor }}
                                />
                            )}
                            <div className="flex flex-col">
                                <span className="font-semibold">{curso.sigla}</span>
                                <span className="text-xs text-muted-foreground">
                                    {curso.nome}
                                </span>
                            </div>
                        </Label>
                    </div>
                ))}
            </div>
        </div>
    );
}
