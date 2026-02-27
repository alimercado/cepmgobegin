import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { BookOpen, Users, ArrowLeft, Loader2, User, Search, Award, AlertTriangle, ShieldCheck, FileText, Calendar, MoveHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { motion, AnimatePresence } from 'framer-motion';
import { GradeBadge } from '@/components/GradeDisplay';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { format } from 'date-fns';
import { DateInput } from '@/components/DateInput';
import { ELOGIO_VALORES, calculateAccumulationTerms } from '@/utils/gradeCalculation';

interface Aluno {
    id: string;
    nome: string;
    matricula: string | null;
    nota_disciplinar?: number;
    foto_url: string | null;
    consentimento_imagem: boolean;
}

interface Turma {
    id: string;
    nome: string;
    ano_letivo: number;
}

export default function TurmaDetalhe() {
    const { id } = useParams();
    const { user, isProfessor, professorId, tenantId, isAdmin } = useAuth();
    const { toast } = useToast();
    const [turma, setTurma] = useState<Turma | null>(null);
    const [alunos, setAlunos] = useState<Aluno[]>([]);
    const [turmas, setTurmas] = useState<Turma[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [isBulkProcessing, setIsBulkProcessing] = useState(false);
    const navigate = useNavigate();

    // Form states for bulk actions (mirrored from AlunoDetalhe)
    const [anotacaoTipo, setAnotacaoTipo] = useState<string>('');
    const [anotacaoDesc, setAnotacaoDesc] = useState('');
    const [anotacaoData, setAnotacaoData] = useState<Date | undefined>(new Date());

    const [elogioTipo, setElogioTipo] = useState<string>('');
    const [elogioDesc, setElogioDesc] = useState('');
    const [elogioData, setElogioData] = useState<Date | undefined>(new Date());
    const [faltaDataInicio, setFaltaDataInicio] = useState<Date | undefined>();
    const [faltaDataFim, setFaltaDataFim] = useState<Date | undefined>();
    const [faltaMotivo, setFaltaMotivo] = useState('');
    const [faltaDetalhes, setFaltaDetalhes] = useState('');
    const [novaTurmaId, setNovaTurmaId] = useState('');
    const [tiposAnotacaoDb, setTiposAnotacaoDb] = useState<any[]>([]);

    // Pedagogical event states
    const [pedagogicoTipo, setPedagogicoTipo] = useState('');
    const [pedagogicoDesc, setPedagogicoDesc] = useState('');
    const [pedagogicoData, setPedagogicoData] = useState<Date | undefined>(new Date());

    useEffect(() => {
        fetchData();
        carregarTipos();
    }, [id]);

    async function carregarTipos() {
        const { data, error } = await (supabase as any)
            .from("tipos_anotacao")
            .select("*")
            .order("categoria", { ascending: true });

        if (!error && data) {
            setTiposAnotacaoDb(data);
        }
    }



    const fetchData = async () => {
        if (!id) return;
        setLoading(true);
        try {
            let turmasQuery = (supabase.from('turmas') as any).select('*').eq('id', id);
            let alunosQuery = (supabase.from('alunos') as any).select('*').eq('turma_id', id);
            let allTurmasQuery = (supabase.from('turmas') as any).select('*');

            if (tenantId) {
                turmasQuery = turmasQuery.eq('tenant_id', tenantId);
                alunosQuery = alunosQuery.eq('tenant_id', tenantId);
                allTurmasQuery = allTurmasQuery.eq('tenant_id', tenantId);
            }

            const [{ data: turmaData }, { data: alunosData }, { data: allTurmas }] = await Promise.all([
                turmasQuery.single(),
                alunosQuery.order('nome'),
                allTurmasQuery.order('ano_letivo', { ascending: false })
            ]);

            if (turmaData) setTurma(turmaData);
            if (alunosData) setAlunos(alunosData as Aluno[]);
            if (allTurmas) setTurmas(allTurmas as Turma[]);
        } catch (error) {
            console.error('Erro ao carregar dados da turma:', error);
            setAlunos([]);
        } finally {
            setLoading(false);
        }
    };

    const handleBulkAnotacao = async () => {
        if (!anotacaoTipo || !anotacaoDesc.trim()) {
            toast({ title: 'Preencha todos os campos', variant: 'destructive' });
            return;
        }
        if (!confirm(`Deseja aplicar esta anotação a todos os ${alunos.length} alunos?`)) return;

        setIsBulkProcessing(true);
        try {
            const anoLetivo = turma?.ano_letivo || new Date().getFullYear();
            // Custom date override (backdating)
            const dateToSave = anotacaoData ? anotacaoData.toISOString() : new Date().toISOString();

            for (const aluno of alunos) {
                let deltaTotal = 0;
                const payload: any = {
                    aluno_id: aluno.id,
                    tipo_id: anotacaoTipo,
                    descricao: anotacaoDesc,
                    lancado_por: user?.id,
                    ano_letivo: anoLetivo,
                    created_at: dateToSave
                };

                if (isProfessor) {
                    // Professor Flow: use aluno_eventos_disciplinares
                    const profPayload: any = {
                        aluno_id: aluno.id,
                        turma_id: id,
                        tenant_id: tenantId,
                        criado_por: professorId,
                        tipo: 'anotacao',
                        tipo_id: anotacaoTipo, // Store ID if needed for detail
                        descricao: anotacaoDesc,
                        status: 'PENDENTE',
                        created_at: dateToSave
                    };
                    await (supabase as any).from('aluno_eventos_disciplinares').insert(profPayload);
                    continue; // Skip the rest of the logic for professor
                }

                await supabase.from('anotacoes').insert(payload);

                // 2. Acúmulos (Busca individual para lógica exata)
                const { data: anotacoes } = await supabase.from('anotacoes').select('tipo, created_at').eq('aluno_id', aluno.id);

                let currentAnotacoes = anotacoes || [];

                // Buscar último termo para resetar contagem
                const { data: lastTermoData } = await supabase
                    .from('termos')
                    .select('created_at')
                    .eq('aluno_id', aluno.id)
                    .order('created_at', { ascending: false })
                    .limit(1)
                    .maybeSingle();

                const lastTermoDate = lastTermoData?.created_at ? new Date(lastTermoData.created_at) : null;

                if (lastTermoDate) {
                    currentAnotacoes = currentAnotacoes.filter(a => new Date(a.created_at) > lastTermoDate);
                }

                // Remove one instance of current type (simulating "before insert")
                const SafeAnotacoesForHelper = [...currentAnotacoes];
                const indexToRemove = SafeAnotacoesForHelper.findIndex(a => a.tipo === anotacaoTipo);
                if (indexToRemove >= 0) {
                    SafeAnotacoesForHelper.splice(indexToRemove, 1);
                }

                const newTerms = calculateAccumulationTerms(anotacaoTipo, SafeAnotacoesForHelper);

                for (const term of newTerms) {
                    await supabase.from('termos').insert({
                        aluno_id: aluno.id,
                        tipo: term.tipo as any,
                        valor_desconto: term.valor_desconto,
                        motivo: term.motivo + ' (coletiva)',
                        created_at: dateToSave
                    });
                    deltaTotal -= Number(term.valor_desconto);
                }

                // Cálculo seguro de nota em lote
                const alunoId = aluno.id;
                const { data: listAnotacoes } = await supabase
                    .from("anotacoes")
                    .select(`
                        id,
                        tipo_id,
                        tipos_anotacao (
                            categoria,
                            nome,
                            peso_base
                        )
                    `)
                    .eq("aluno_id", alunoId);

                let nota = 8;
                let leves = 0;
                let medias = 0;

                if (listAnotacoes && listAnotacoes.length > 0) {
                    listAnotacoes.forEach((item: any) => {
                        const tipoRow = item.tipos_anotacao;
                        if (!tipoRow) return;

                        const nome = tipoRow.nome;
                        const pesoInfo = tipoRow.peso_base;
                        const peso = Math.abs(Number(pesoInfo) || 0);

                        if (nome === "Leve") {
                            leves++;
                        }
                        else if (nome === "Média") {
                            medias++;
                        }
                        else if (nome === "Grave" || nome === "Gravíssima") {
                            nota -= peso;
                        }
                        else {
                            nota += peso;
                        }
                    });

                    nota -= Math.floor(leves / 3) * 0.20;
                    nota -= Math.floor(medias / 3) * 0.30;
                }

                if (nota > 10) nota = 10;
                if (nota < 0) nota = 0;

                nota = Number(nota.toFixed(2));

                await supabase
                    .from("alunos")
                    .update({ nota_disciplinar: nota } as any)
                    .eq("id", alunoId);
            }

            toast({ title: 'Anotações registradas em lote!' });
            setAnotacaoTipo('');
            setAnotacaoDesc('');
            setAnotacaoData(new Date());
            fetchData();
        } catch (error: any) {
            toast({ title: 'Erro no lançamento em lote', description: error.message, variant: 'destructive' });
        } finally {
            setIsBulkProcessing(false);
        }
    };

    const handleBulkElogio = async () => {
        if (!elogioTipo) {
            toast({ title: 'Selecione o tipo', variant: 'destructive' });
            return;
        }
        if (!confirm(`Deseja aplicar este elogio a todos os ${alunos.length} alunos?`)) return;

        setIsBulkProcessing(true);
        try {
            const anoLetivo = turma?.ano_letivo || new Date().getFullYear();
            const delta = ELOGIO_VALORES[elogioTipo] || 0;
            // Custom date override
            const dateToSave = elogioData ? elogioData.toISOString() : new Date().toISOString();

            for (const aluno of alunos) {
                const payload: any = {
                    aluno_id: aluno.id,
                    tipo_id: elogioTipo,
                    descricao: elogioDesc || 'Elogio coletivo para a turma',
                    lancado_por: user?.id,
                    ano_letivo: anoLetivo,
                    created_at: dateToSave
                };

                if (isProfessor) {
                    // Professor Flow: use aluno_eventos_disciplinares
                    const profPayload: any = {
                        aluno_id: aluno.id,
                        turma_id: id,
                        tenant_id: tenantId,
                        criado_por: professorId,
                        tipo: 'elogio',
                        tipo_id: elogioTipo,
                        descricao: elogioDesc || 'Elogio coletivo para a turma',
                        status: 'PENDENTE',
                        created_at: dateToSave
                    };
                    await (supabase as any).from('aluno_eventos_disciplinares').insert(profPayload);
                    continue; // Skip rest of logic
                }

                await supabase.from('anotacoes').insert(payload);

                // Cálculo seguro de nota em lote
                const alunoId = aluno.id;
                const { data: listAnotacoes } = await supabase
                    .from("anotacoes")
                    .select(`
                        id,
                        tipo_id,
                        tipos_anotacao (
                            categoria,
                            nome,
                            peso_base
                        )
                    `)
                    .eq("aluno_id", alunoId);

                let nota = 8;
                let leves = 0;
                let medias = 0;

                if (listAnotacoes && listAnotacoes.length > 0) {
                    listAnotacoes.forEach((item: any) => {
                        const tipoRow = item.tipos_anotacao;
                        if (!tipoRow) return;

                        const nome = tipoRow.nome;
                        const pesoInfo = tipoRow.peso_base;
                        const peso = Math.abs(Number(pesoInfo) || 0);

                        if (nome === "Leve") {
                            leves++;
                        }
                        else if (nome === "Média") {
                            medias++;
                        }
                        else if (nome === "Grave" || nome === "Gravíssima") {
                            nota -= peso;
                        }
                        else {
                            nota += peso;
                        }
                    });

                    nota -= Math.floor(leves / 3) * 0.20;
                    nota -= Math.floor(medias / 3) * 0.30;
                }

                if (nota > 10) nota = 10;
                if (nota < 0) nota = 0;

                nota = Number(nota.toFixed(2));

                await supabase
                    .from("alunos")
                    .update({ nota_disciplinar: nota } as any)
                    .eq("id", alunoId);
            }

            toast({ title: 'Elogios registrados em lote!' });
            setElogioTipo('');
            setElogioDesc('');
            setElogioData(new Date());
            fetchData();
        } catch (error: any) {
            toast({ title: 'Erro no lançamento em lote', description: error.message, variant: 'destructive' });
        } finally {
            setIsBulkProcessing(false);
        }
    };

    const handleBulkFalta = async () => {
        if (!faltaDataInicio || !faltaDataFim || !faltaMotivo) {
            toast({ title: 'Preencha os campos obrigatórios', variant: 'destructive' });
            return;
        }
        if (!confirm(`Deseja registrar falta para todos os ${alunos.length} alunos?`)) return;

        setIsBulkProcessing(true);
        try {
            const anoLetivo = turma?.ano_letivo || new Date().getFullYear();

            for (const aluno of alunos) {
                // Override created_at with Start Date
                const dateToSave = faltaDataInicio ? format(faltaDataInicio, "yyyy-MM-dd'T'12:00:00") : new Date().toISOString();
                await supabase.from('faltas').insert({
                    aluno_id: aluno.id,
                    data_inicio: format(faltaDataInicio, 'yyyy-MM-dd'),
                    data_fim: format(faltaDataFim, 'yyyy-MM-dd'),
                    motivo: faltaMotivo,
                    detalhes: faltaDetalhes || 'Falta coletiva registrada pela turma',
                    lancado_por: user?.id,
                    ano_letivo: anoLetivo,
                    created_at: dateToSave
                });
            }

            toast({ title: 'Faltas registradas em lote!' });
            setFaltaDataInicio(undefined);
            setFaltaDataFim(undefined);
            setFaltaMotivo('');
            setFaltaDetalhes('');
            fetchData();
        } catch (error: any) {
            toast({ title: 'Erro no lançamento em lote', description: error.message, variant: 'destructive' });
        } finally {
            setIsBulkProcessing(false);
        }
    };

    const handleBulkTransfer = async () => {
        if (!novaTurmaId) {
            toast({ title: 'Selecione a turma de destino', variant: 'destructive' });
            return;
        }
        if (novaTurmaId === id) {
            toast({ title: 'A turma de destino deve ser diferente da atual', variant: 'destructive' });
            return;
        }
        if (!confirm(`Deseja transferir todos os ${alunos.length} alunos para a nova turma?`)) return;

        setIsBulkProcessing(true);
        try {
            const { error } = await supabase
                .from('alunos')
                .update({ turma_id: novaTurmaId })
                .eq('turma_id', id);

            if (error) throw error;

            toast({ title: 'Transferência concluída!', description: `${alunos.length} alunos movidos.` });
            navigate('/turmas');
        } catch (error: any) {
            toast({ title: 'Erro na transferência', description: error.message, variant: 'destructive' });
        } finally {
            setIsBulkProcessing(false);
        }
    };

    const handleBulkPedagogico = async () => {
        if (!pedagogicoTipo || !pedagogicoDesc.trim()) {
            toast({ title: 'Preencha todos os campos', variant: 'destructive' });
            return;
        }
        if (!confirm(`Deseja aplicar este evento pedagógico a todos os ${alunos.length} alunos?`)) return;

        setIsBulkProcessing(true);
        try {
            const dateToSave = pedagogicoData ? pedagogicoData.toISOString() : new Date().toISOString();

            for (const aluno of alunos) {
                const payload: any = {
                    aluno_id: aluno.id,
                    turma_id: id,
                    tenant_id: tenantId,
                    professor_id: professorId,
                    tipo: pedagogicoTipo,
                    descricao: pedagogicoDesc,
                    status: 'PENDENTE',
                    created_at: dateToSave
                };

                const { error } = await (supabase as any).from('aluno_eventos_pedagogicos').insert(payload);
                if (error) throw error;
            }

            toast({ title: 'Eventos pedagógicos registrados em lote!' });
            setPedagogicoTipo('');
            setPedagogicoDesc('');
            setPedagogicoData(new Date());
        } catch (error: any) {
            console.error('Erro no lançamento pedagógico:', error);
            toast({ title: 'Erro no lançamento em lote', description: error.message, variant: 'destructive' });
        } finally {
            setIsBulkProcessing(false);
        }
    };

    const filteredAlunos = (alunos || []).filter(a =>
        (a.nome || '').toLowerCase().includes(search.toLowerCase()) ||
        (a.matricula || '').includes(search)
    );

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    if (!turma) {
        return (
            <div className="text-center py-12">
                <p className="text-red-500 font-bold">Turma não encontrada.</p>
                <Button onClick={() => navigate('/turmas')} variant="ghost" className="mt-4">
                    <ArrowLeft className="mr-2" /> Voltar
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <BookOpen className="h-8 w-8 text-accent" />
                        <h1 className="text-3xl font-bold text-navy">Turma {turma.nome}</h1>
                    </div>
                    <p className="text-muted-foreground ml-10">Ano Letivo {turma.ano_letivo} • {alunos.length} Alunos</p>
                </div>
                <Button variant="outline" onClick={() => navigate('/turmas')} className="text-navy">
                    <ArrowLeft className="mr-2" size={16} /> Voltar
                </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="card-military p-4">
                    <Label className="text-xs font-bold text-muted-foreground uppercase mb-2 block">Cerca Rápida</Label>
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Buscar aluno nesta turma..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="pl-10"
                        />
                    </div>
                </div>

                <div className="card-military p-4 border-accent/20 bg-accent/5">
                    <Label className="text-xs font-bold text-accent uppercase mb-2 block">Lançamento em Lote (Toda a Turma)</Label>

                    <Tabs defaultValue="anotacoes" className="w-full">
                        <TabsList className="grid grid-cols-5 bg-muted/50 mb-4 h-9">
                            <TabsTrigger value="anotacoes" className="text-[10px] uppercase font-bold">Anotações</TabsTrigger>
                            <TabsTrigger value="elogios" className="text-[10px] uppercase font-bold">Elogios</TabsTrigger>
                            <TabsTrigger value="pedagogico" className="text-[10px] uppercase font-bold">Pedagógico</TabsTrigger>
                            <TabsTrigger value="faltas" className="text-[10px] uppercase font-bold">Faltas</TabsTrigger>
                            <TabsTrigger value="transfer" className="text-[10px] uppercase font-bold">Mudar</TabsTrigger>
                        </TabsList>

                        <TabsContent value="anotacoes" className="space-y-3 mt-0">
                            <div className="flex gap-2">
                                <Select value={anotacaoTipo} onValueChange={setAnotacaoTipo}>
                                    <SelectTrigger className="h-9 w-1/2"><SelectValue placeholder="Tipo da anotação" /></SelectTrigger>
                                    <SelectContent>
                                        {tiposAnotacaoDb.map((tipo) => (
                                            <SelectItem key={tipo.id} value={tipo.id}>
                                                {tipo.categoria} - {tipo.nome}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <DateInput value={anotacaoData} onChange={setAnotacaoData} placeholder="Data" className="w-1/2" />
                            </div>
                            <Textarea
                                placeholder="Descrição da anotação coletiva..."
                                value={anotacaoDesc}
                                onChange={e => setAnotacaoDesc(e.target.value)}
                                className="min-h-[60px] text-sm"
                            />
                            <Button className="w-full btn-military h-9" size="sm" onClick={handleBulkAnotacao} disabled={isBulkProcessing || alunos.length === 0}>
                                {isBulkProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
                                Aplicar a Todos
                            </Button>
                        </TabsContent>

                        <TabsContent value="elogios" className="space-y-3 mt-0">
                            <div className="flex gap-2">
                                <Select value={elogioTipo} onValueChange={setElogioTipo}>
                                    <SelectTrigger className="h-9 w-1/2"><SelectValue placeholder="Tipo do elogio" /></SelectTrigger>
                                    <SelectContent>
                                        {tiposAnotacaoDb.map((tipo) => (
                                            <SelectItem key={tipo.id} value={tipo.id}>
                                                {tipo.categoria} - {tipo.nome}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <DateInput value={elogioData} onChange={setElogioData} placeholder="Data" className="w-1/2" />
                            </div>
                            <Textarea
                                placeholder="Descrição do elogio coletivo..."
                                value={elogioDesc}
                                onChange={e => setElogioDesc(e.target.value)}
                                className="min-h-[60px] text-sm"
                            />
                            <Button className="w-full btn-gold h-9" size="sm" onClick={handleBulkElogio} disabled={isBulkProcessing || alunos.length === 0}>
                                {isBulkProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Award className="h-4 w-4 mr-2" />}
                                Elogiar Todos
                            </Button>
                        </TabsContent>

                        <TabsContent value="pedagogico" className="space-y-3 mt-0">
                            <div className="flex gap-2">
                                <Select value={pedagogicoTipo} onValueChange={setPedagogicoTipo}>
                                    <SelectTrigger className="h-9 w-1/2"><SelectValue placeholder="Tipo do evento" /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="nao_fez_tarefa">Não fez tarefa</SelectItem>
                                        <SelectItem value="participativo">Aluno participativo</SelectItem>
                                        <SelectItem value="sem_material">Sem material</SelectItem>
                                        <SelectItem value="conversas_paralelas">Conversas paralelas</SelectItem>
                                        <SelectItem value="outros">Outros</SelectItem>
                                    </SelectContent>
                                </Select>
                                <DateInput value={pedagogicoData} onChange={setPedagogicoData} placeholder="Data" className="w-1/2" />
                            </div>
                            <Textarea
                                placeholder="Descrição do evento pedagógico..."
                                value={pedagogicoDesc}
                                onChange={e => setPedagogicoDesc(e.target.value)}
                                className="min-h-[60px] text-sm"
                            />
                            <Button className="w-full btn-military h-9 bg-accent hover:bg-accent/90" size="sm" onClick={handleBulkPedagogico} disabled={isBulkProcessing || alunos.length === 0}>
                                {isBulkProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4 mr-2" />}
                                Aplicar Pedagógico
                            </Button>
                        </TabsContent>

                        <TabsContent value="faltas" className="space-y-2 mt-0">
                            <div className="grid grid-cols-2 gap-2">
                                <DateInput value={faltaDataInicio} onChange={setFaltaDataInicio} placeholder="Data Início" />
                                <DateInput value={faltaDataFim} onChange={setFaltaDataFim} placeholder="Data Fim" />
                            </div>
                            <Input placeholder="Motivo da falta coletiva" value={faltaMotivo} onChange={e => setFaltaMotivo(e.target.value)} className="h-9 text-sm" />
                            <Button className="w-full h-9 bg-blue-600 hover:bg-blue-700 text-white" size="sm" onClick={handleBulkFalta} disabled={isBulkProcessing || alunos.length === 0}>
                                {isBulkProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calendar className="h-4 w-4 mr-2" />}
                                Registrar Faltas
                            </Button>
                        </TabsContent>

                        <TabsContent value="transfer" className="space-y-3 mt-0">
                            <Label className="text-[10px] text-muted-foreground uppercase">Nova Turma de Destino</Label>
                            <Select value={novaTurmaId} onValueChange={setNovaTurmaId}>
                                <SelectTrigger className="h-9"><SelectValue placeholder="Selecione a turma..." /></SelectTrigger>
                                <SelectContent>
                                    {turmas.filter(t => t.id !== id).map(t => (
                                        <SelectItem key={t.id} value={t.id}>{t.nome} - {t.ano_letivo}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Button className="w-full h-9 bg-orange-600 hover:bg-orange-700 text-white" size="sm" onClick={handleBulkTransfer} disabled={isBulkProcessing || alunos.length === 0}>
                                {isBulkProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoveHorizontal className="h-4 w-4 mr-2" />}
                                Transferir Alunos
                            </Button>
                        </TabsContent>
                    </Tabs>
                </div>
            </div>

            {filteredAlunos.length === 0 ? (
                <div className="text-center py-12 bg-muted/10 rounded-lg border-2 border-dashed border-border text-muted-foreground italic">
                    Nenhum aluno encontrado nesta turma.
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <AnimatePresence>
                        {filteredAlunos.map((aluno, index) => (
                            <motion.div
                                key={aluno.id}
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: index * 0.03 }}
                                onClick={() => navigate(`/alunos/${aluno.id}`)}
                                className="card-military p-4 cursor-pointer group hover:bg-navy/5 transition-colors"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 rounded-full overflow-hidden bg-muted flex items-center justify-center border-2 border-border group-hover:border-accent">
                                        {aluno.foto_url && aluno.consentimento_imagem ? (
                                            <img src={aluno.foto_url} alt={aluno.nome} className="w-full h-full object-cover" />
                                        ) : (
                                            <User className="h-6 w-6 text-muted-foreground" />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <h4 className="font-bold text-navy truncate group-hover:text-gold transition-colors">{aluno.nome}</h4>
                                        <p className="text-xs text-muted-foreground">Matrícula: {aluno.matricula || '---'}</p>
                                    </div>
                                    <GradeBadge nota={aluno.nota_disciplinar !== undefined ? aluno.nota_disciplinar : 8} />
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </div>
            )}
        </div>
    );
}
