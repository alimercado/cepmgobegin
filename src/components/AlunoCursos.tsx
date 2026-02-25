import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion";

interface Curso {
    id: string;
    sigla: string;
    nome: string;
    cor?: string;
    ativo?: boolean;
}

interface AlunoCursosProps {
    alunoId: string;
}

export function AlunoCursos({ alunoId }: AlunoCursosProps) {
    const [cursos, setCursos] = useState<Curso[]>([]);
    const [vinculosOriginais, setVinculosOriginais] = useState<string[]>([]);
    const [vinculos, setVinculos] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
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
            // 1. Busque todos os cursos
            const { data: cursosData, error: cursosError } = await sb
                .from("superdados")
                .select("id, sigla, nome, cor")
                .order("nome");

            if (cursosError) throw cursosError;
            setCursos(cursosData || []);

            // 2. Busque os cursos que o aluno já participa
            const { data: vinculosData, error: vinculosError } = await sb
                .from("aluno_cursos")
                .select("curso_id")
                .eq("aluno_id", alunoId);

            if (vinculosError) throw vinculosError;
            const ids = (vinculosData || []).map((v: any) => v.curso_id);
            setVinculosOriginais(ids);
            setVinculos(ids);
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

    const handleToggle = (cursoId: string, checked: boolean) => {
        if (checked) {
            setVinculos((prev) => [...prev, cursoId]);
        } else {
            setVinculos((prev) => prev.filter((id) => id !== cursoId));
        }
    };

    const handleSave = async () => {
        const sb = supabase as any;
        setIsSaving(true);
        try {
            // Cursos a adicionar
            const cursosParaAdicionar = vinculos.filter(
                (id) => !vinculosOriginais.includes(id)
            );

            // Cursos a remover
            const cursosParaRemover = vinculosOriginais.filter(
                (id) => !vinculos.includes(id)
            );

            if (cursosParaRemover.length > 0) {
                const { error: deleteError } = await sb
                    .from("aluno_cursos")
                    .delete()
                    .eq("aluno_id", alunoId)
                    .in("curso_id", cursosParaRemover);

                if (deleteError) throw deleteError;
            }

            if (cursosParaAdicionar.length > 0) {
                const inserts = cursosParaAdicionar.map((cursoId) => ({
                    aluno_id: alunoId,
                    curso_id: cursoId,
                    status: 'ativo'
                }));
                const { error: insertError } = await sb
                    .from("aluno_cursos")
                    .insert(inserts);

                if (insertError) throw insertError;
            }

            toast({
                title: "Sucesso",
                description: "Cursos alterados com sucesso.",
            });

            // Atualizar o estado original após salvar para refletir a nova realidade
            setVinculosOriginais([...vinculos]);
        } catch (error: any) {
            console.error("Erro ao atualizar vínculo:", error);
            toast({
                title: "Erro ao atualizar os cursos do aluno",
                description: error.message,
                variant: "destructive",
            });
            // Reverter alteração otimista em caso de erro
            fetchData();
        } finally {
            setIsSaving(false);
        }
    };

    const isDirty =
        vinculos.length !== vinculosOriginais.length ||
        vinculos.some(id => !vinculosOriginais.includes(id));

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
                Nenhum curso foi encontrado no sistema.
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="cursos">
                    <AccordionTrigger className="text-lg font-medium text-foreground hover:no-underline">
                        Gerenciar Cursos do Aluno
                    </AccordionTrigger>
                    <AccordionContent>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 pb-2">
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
                    </AccordionContent>
                </AccordionItem>
            </Accordion>
            <div className="flex justify-end pt-4 border-t">
                <Button
                    onClick={handleSave}
                    disabled={!isDirty || isSaving}
                >
                    {isSaving ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Salvando...
                        </>
                    ) : (
                        "Salvar Alterações"
                    )}
                </Button>
            </div>
        </div>
    );
}
