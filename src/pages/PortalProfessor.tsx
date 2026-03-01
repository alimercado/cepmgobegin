/**
 * PortalProfessor.tsx
 * ─────────────────────────────────────────────────────────────────
 * Portal exclusivo do professor. Permite:
 *   1. Visualizar suas turmas (via RLS)
 *   2. Ver alunos de cada turma
 *   3. Lançar eventos pedagógicos (Anotação, Elogio, Falta)
 *      → inseridos em aluno_eventos_pedagogicos com status = 'PENDENTE'
 *   4. Acompanhar o histórico de eventos enviados e seus status
 *
 * REGRAS:
 *   - Nenhum formulário é bloqueado por status
 *   - Formulário sempre renderiza após submit
 *   - Erros nunca são silenciosos
 *   - Estado de turma/aluno persiste ao trocar abas
 * ─────────────────────────────────────────────────────────────────
 */

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
    BookOpen,
    Users,
    ClipboardList,
    PlusCircle,
    Loader2,
    CheckCircle2,
    XCircle,
    Clock,
    ChevronRight,
    ArrowLeft,
    Send,
    GraduationCap,
    AlertCircle,
    Star,
    AlertTriangle,
    FileText,
    RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';

// ─── Types ──────────────────────────────────────────────────────────────────

interface Turma { id: string; nome: string; ano_letivo: number; }
interface Aluno { id: string; nome: string; matricula: string | null; }
interface EventoPedagogico {
    id: string; aluno_id: string; tipo: string;
    descricao: string | null; status: string; created_at: string;
    aluno_nome?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
    const s = (status || '').toUpperCase();
    if (s === 'APROVADO') return (
        <Badge className="bg-green-500/20 text-green-700 border-green-300 gap-1">
            <CheckCircle2 className="h-3 w-3" /> Aprovado
        </Badge>
    );
    if (s === 'REJEITADO') return (
        <Badge className="bg-red-500/20 text-red-700 border-red-300 gap-1">
            <XCircle className="h-3 w-3" /> Rejeitado
        </Badge>
    );
    return (
        <Badge className="bg-yellow-500/20 text-yellow-700 border-yellow-300 gap-1">
            <Clock className="h-3 w-3" /> Pendente
        </Badge>
    );
}

const TIPO_INFO: Record<string, { label: string; color: string; icon: React.ReactNode; desc: string }> = {
    anotacao: { label: 'Anotação Disciplinar', color: 'text-orange-700 bg-orange-500/10 border-orange-200', icon: <FileText className="h-4 w-4" />, desc: 'Registre uma ocorrência disciplinar.' },
    elogio: { label: 'Elogio', color: 'text-green-700 bg-green-500/10 border-green-200', icon: <Star className="h-4 w-4" />, desc: 'Reconheça comportamento positivo do aluno.' },
    falta: { label: 'Ocorrência / Falta', color: 'text-red-700 bg-red-500/10 border-red-200', icon: <AlertTriangle className="h-4 w-4" />, desc: 'Registre ausência ou ocorrência.' },
};

// ─── Formulário de lançamento ─────────────────────────────────────────────────

interface FormLancamentoProps {
    aluno: Aluno;
    turmaId: string;
    professorId: string | null;
    tenantId: string | null;
    onSuccess: () => void;
    onVoltar: () => void;
}

function FormLancamento({ aluno, turmaId, professorId, tenantId, onSuccess, onVoltar }: FormLancamentoProps) {
    const { toast } = useToast();
    const [tipoSelecionado, setTipoSelecionado] = useState<string>('');
    const [descricao, setDescricao] = useState('');
    const [saving, setSaving] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const [sucessoMsg, setSucessoMsg] = useState<string | null>(null);

    const handleEnviar = async () => {
        setErro(null);
        setSucessoMsg(null);

        if (!tipoSelecionado) { setErro('Selecione o tipo de registro.'); return; }
        if (!descricao.trim()) { setErro('A descrição é obrigatória.'); return; }
        if (!aluno?.id) { setErro('Aluno inválido. Volte e selecione novamente.'); return; }

        setSaving(true);

        const payload: Record<string, any> = {
            aluno_id: aluno.id,
            turma_id: turmaId,
            tipo: tipoSelecionado,
            descricao: descricao.trim(),
            status: 'PENDENTE',
        };
        if (professorId) payload.professor_id = professorId;
        if (tenantId) payload.tenant_id = tenantId;

        try {
            const { error } = await (supabase as any)
                .from('aluno_eventos_pedagogicos')
                .insert(payload);

            if (error) {
                console.error('[PortalProfessor] Erro INSERT:', error);
                const msg = error.message || 'Erro desconhecido ao enviar.';
                setErro(`Erro: ${msg}`);
                toast({ title: 'Erro ao enviar registro.', description: msg, variant: 'destructive' });
            } else {
                const tipoLabel = TIPO_INFO[tipoSelecionado]?.label || tipoSelecionado;
                setSucessoMsg(`${tipoLabel} enviado com sucesso! Aguardando aprovação do administrador.`);
                toast({ title: `${tipoLabel} enviado!`, description: 'Aguardando aprovação.' });
                setDescricao('');
                setTipoSelecionado('');
                onSuccess();
            }
        } catch (err: any) {
            console.error('[PortalProfessor] Exceção:', err);
            const msg = err?.message || 'Erro inesperado.';
            setErro(`Erro inesperado: ${msg}`);
            toast({ title: 'Erro inesperado.', description: msg, variant: 'destructive' });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="max-w-xl mx-auto">
            {/* Header do aluno */}
            <button
                id="btn-voltar-aluno"
                onClick={onVoltar}
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-5 transition-colors"
            >
                <ArrowLeft className="h-4 w-4" /> Voltar à lista
            </button>

            <div className="flex items-center gap-3 p-4 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 mb-6">
                <div className="h-10 w-10 rounded-full bg-[#D4AF37]/20 flex items-center justify-center font-bold text-[#D4AF37]">
                    {aluno.nome.charAt(0).toUpperCase()}
                </div>
                <div>
                    <p className="font-bold text-foreground">{aluno.nome}</p>
                    <p className="text-xs text-muted-foreground">Matrícula: {aluno.matricula || '—'}</p>
                </div>
            </div>

            {/* Mensagem de sucesso (persistente, não fecha o form) */}
            {sucessoMsg && (
                <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-start gap-3 p-3 rounded-lg bg-green-500/10 border border-green-200 text-green-800 mb-4"
                >
                    <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
                    <p className="text-sm">{sucessoMsg}</p>
                </motion.div>
            )}

            {/* Mensagem de erro (sempre visível) */}
            {erro && (
                <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-start gap-3 p-3 rounded-lg bg-red-500/10 border border-red-200 text-red-800 mb-4"
                >
                    <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                    <p className="text-sm">{erro}</p>
                </motion.div>
            )}

            {/* Seleção de tipo (sempre visível) */}
            <div className="mb-5">
                <p className="text-sm font-semibold text-foreground mb-3">Tipo de registro <span className="text-destructive">*</span></p>
                <div className="grid grid-cols-1 gap-2">
                    {Object.entries(TIPO_INFO).map(([key, info]) => (
                        <button
                            key={key}
                            id={`tipo-${key}`}
                            type="button"
                            onClick={() => { setTipoSelecionado(key); setErro(null); setSucessoMsg(null); }}
                            className={`flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all ${tipoSelecionado === key
                                ? `border-current ${info.color} shadow-sm`
                                : 'border-border bg-card hover:border-border/60 hover:bg-muted/30'
                                }`}
                        >
                            <span className={`p-1.5 rounded-lg ${tipoSelecionado === key ? info.color : 'bg-muted text-muted-foreground'}`}>
                                {info.icon}
                            </span>
                            <div>
                                <p className={`font-bold text-sm ${tipoSelecionado === key ? '' : 'text-foreground'}`}>{info.label}</p>
                                <p className="text-xs text-muted-foreground">{info.desc}</p>
                            </div>
                            {tipoSelecionado === key && (
                                <CheckCircle2 className="h-4 w-4 ml-auto shrink-0 text-current" />
                            )}
                        </button>
                    ))}
                </div>
            </div>

            {/* Descrição (sempre visível) */}
            <div className="mb-5">
                <label className="text-sm font-semibold text-foreground block mb-2">
                    Descrição <span className="text-destructive">*</span>
                </label>
                <Textarea
                    id="desc-evento"
                    placeholder={
                        tipoSelecionado === 'elogio' ? 'Descreva o comportamento positivo observado...' :
                            tipoSelecionado === 'falta' ? 'Descreva a falta ou ocorrência...' :
                                'Descreva o ocorrido detalhadamente...'
                    }
                    value={descricao}
                    onChange={e => { setDescricao(e.target.value); setErro(null); }}
                    rows={4}
                    className="resize-none"
                />
                <p className="text-xs text-muted-foreground mt-1">{descricao.length}/500 caracteres</p>
            </div>

            <p className="text-xs text-muted-foreground italic mb-4 p-3 bg-muted/30 rounded-lg border border-border">
                ℹ️ Este registro será enviado como <strong>Pendente</strong> e só aparecerá no histórico do aluno após aprovação do administrador.
            </p>

            {/* Botão de envio (sempre visível e funcional) */}
            <Button
                id="btn-enviar-evento"
                className="w-full bg-[#D4AF37] hover:bg-[#c09b30] text-black font-bold py-6 gap-2 text-base"
                onClick={handleEnviar}
                disabled={saving}
            >
                {saving ? (
                    <><Loader2 className="h-5 w-5 animate-spin" /> Enviando...</>
                ) : (
                    <><Send className="h-5 w-5" /> Enviar para Aprovação</>
                )}
            </Button>
        </div>
    );
}

// ─── Página principal ─────────────────────────────────────────────────────────

type Tab = 'turmas' | 'historico';

export default function PortalProfessor() {
    const { professorId, tenantId } = useAuth();
    const { toast } = useToast();

    const [activeTab, setActiveTab] = useState<Tab>('turmas');

    // Turmas / Alunos — estado PERSISTE ao trocar abas
    const [turmas, setTurmas] = useState<Turma[]>([]);
    const [loadingTurmas, setLoadingTurmas] = useState(true);
    const [selectedTurma, setSelectedTurma] = useState<Turma | null>(null);
    const [alunos, setAlunos] = useState<Aluno[]>([]);
    const [loadingAlunos, setLoadingAlunos] = useState(false);
    const [selectedAluno, setSelectedAluno] = useState<Aluno | null>(null);

    // Histórico
    const [historico, setHistorico] = useState<EventoPedagogico[]>([]);
    const [loadingHistorico, setLoadingHistorico] = useState(false);
    const [erroHistorico, setErroHistorico] = useState<string | null>(null);

    // ── Fetch turmas ─────────────────────────────────────────────────────────
    const fetchTurmas = useCallback(async () => {
        setLoadingTurmas(true);
        try {
            const { data, error } = await supabase
                .from('turmas')
                .select('id, nome, ano_letivo')
                .order('ano_letivo', { ascending: false });
            if (error) throw error;
            setTurmas(data || []);
        } catch (err: any) {
            console.error('[PortalProfessor] fetchTurmas:', err);
            toast({ title: 'Erro ao carregar turmas.', description: err.message, variant: 'destructive' });
        }
        setLoadingTurmas(false);
    }, [toast]);

    useEffect(() => { fetchTurmas(); }, [fetchTurmas]);

    // ── Fetch alunos ──────────────────────────────────────────────────────────
    const fetchAlunos = async (turma: Turma) => {
        setSelectedTurma(turma);
        setSelectedAluno(null);
        setAlunos([]);
        setLoadingAlunos(true);
        try {
            const { data, error } = await supabase
                .from('alunos')
                .select('id, nome, matricula')
                .eq('turma_id', turma.id)
                .eq('arquivado', false)
                .order('nome');
            if (error) throw error;
            setAlunos(data || []);
        } catch (err: any) {
            console.error('[PortalProfessor] fetchAlunos:', err);
            toast({ title: 'Erro ao carregar alunos.', description: err.message, variant: 'destructive' });
        }
        setLoadingAlunos(false);
    };

    // ── Fetch histórico ───────────────────────────────────────────────────────
    const fetchHistorico = useCallback(async () => {
        if (!professorId) {
            setErroHistorico('ID do professor não encontrado. Tente fazer logout e entrar novamente.');
            return;
        }
        setLoadingHistorico(true);
        setErroHistorico(null);
        try {
            const { data: eventos, error } = await (supabase as any)
                .from('aluno_eventos_pedagogicos')
                .select('id, aluno_id, tipo, descricao, status, created_at')
                .eq('professor_id', professorId)
                .order('created_at', { ascending: false });

            if (error) throw error;

            const list: EventoPedagogico[] = eventos || [];

            // Enrich with aluno names
            const alunoIds = [...new Set(list.map(e => e.aluno_id))];
            if (alunoIds.length > 0) {
                const { data: alunosData } = await supabase
                    .from('alunos').select('id, nome').in('id', alunoIds);
                const map = new Map<string, string>();
                (alunosData || []).forEach(a => map.set(a.id, a.nome));
                list.forEach(e => { e.aluno_nome = map.get(e.aluno_id) || '—'; });
            }

            setHistorico(list);
        } catch (err: any) {
            console.error('[PortalProfessor] fetchHistorico:', err);
            setErroHistorico(`Erro: ${err.message || 'Falha ao carregar histórico.'}`);
        }
        setLoadingHistorico(false);
    }, [professorId]);

    useEffect(() => {
        if (activeTab === 'historico') fetchHistorico();
    }, [activeTab, fetchHistorico]);

    // ── Type labels ───────────────────────────────────────────────────────────
    const tipoBadgeClass = (tipo: string) => {
        if (tipo === 'elogio') return 'bg-green-500/15 text-green-700 border-green-300';
        if (tipo === 'falta') return 'bg-red-500/15 text-red-700 border-red-300';
        if (tipo === 'anotacao') return 'bg-orange-500/15 text-orange-700 border-orange-300';
        return 'bg-blue-500/15 text-blue-700 border-blue-300';
    };

    // ─── Render ───────────────────────────────────────────────────────────────
    return (
        <div className="max-w-4xl mx-auto">
            {/* Header */}
            <div className="flex items-center gap-3 mb-6">
                <div className="p-2 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30">
                    <GraduationCap className="h-6 w-6 text-[#D4AF37]" />
                </div>
                <div>
                    <h1 className="text-xl font-bold font-serif text-foreground">Portal do Professor</h1>
                    <p className="text-xs text-muted-foreground">Lançamento de registros pedagógicos</p>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-2 mb-6 bg-muted/40 p-1 rounded-xl border border-border w-fit">
                {([
                    { key: 'turmas', label: 'Turmas & Alunos', icon: BookOpen },
                    { key: 'historico', label: 'Meus Registros', icon: ClipboardList },
                ] as const).map(({ key, label, icon: Icon }) => (
                    <button
                        key={key}
                        id={`tab-${key}`}
                        onClick={() => setActiveTab(key)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${activeTab === key
                            ? 'bg-[#D4AF37] text-black shadow-md'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                            }`}
                    >
                        <Icon className="h-4 w-4" />
                        {label}
                    </button>
                ))}
            </div>

            <AnimatePresence mode="wait">

                {/* ── TAB: Turmas & Alunos ──────────────────────────────────── */}
                {activeTab === 'turmas' && (
                    <motion.div
                        key="turmas"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.2 }}
                    >
                        {/* State: nenhuma turma selecionada */}
                        {!selectedTurma && (
                            <div className="space-y-3">
                                <p className="text-sm text-muted-foreground mb-4">
                                    Selecione uma turma para ver seus alunos e registrar ocorrências.
                                </p>
                                {loadingTurmas ? (
                                    <div className="flex justify-center py-10">
                                        <Loader2 className="h-8 w-8 animate-spin text-[#D4AF37]" />
                                    </div>
                                ) : turmas.length === 0 ? (
                                    <div className="text-center py-10 text-muted-foreground">
                                        <BookOpen className="h-10 w-10 mx-auto mb-2 opacity-30" />
                                        <p>Nenhuma turma disponível.</p>
                                        <p className="text-xs mt-1">Peça ao administrador para vinculá-lo a uma turma.</p>
                                    </div>
                                ) : (
                                    turmas.map(turma => (
                                        <motion.button
                                            key={turma.id}
                                            id={`turma-${turma.id}`}
                                            onClick={() => fetchAlunos(turma)}
                                            whileHover={{ scale: 1.01, x: 4 }}
                                            whileTap={{ scale: 0.99 }}
                                            className="w-full flex items-center justify-between p-4 rounded-xl bg-card border border-border hover:border-[#D4AF37]/50 hover:shadow-md transition-all text-left"
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className="p-2 rounded-lg bg-[#D4AF37]/10">
                                                    <BookOpen className="h-4 w-4 text-[#D4AF37]" />
                                                </div>
                                                <div>
                                                    <p className="font-bold text-foreground">{turma.nome}</p>
                                                    <p className="text-xs text-muted-foreground">Ano letivo: {turma.ano_letivo}</p>
                                                </div>
                                            </div>
                                            <ChevronRight className="h-5 w-5 text-muted-foreground" />
                                        </motion.button>
                                    ))
                                )}
                            </div>
                        )}

                        {/* State: turma selecionada, nenhum aluno selecionado */}
                        {selectedTurma && !selectedAluno && (
                            <div>
                                <button
                                    id="btn-voltar-turmas"
                                    onClick={() => { setSelectedTurma(null); setAlunos([]); }}
                                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"
                                >
                                    <ArrowLeft className="h-4 w-4" /> Voltar às turmas
                                </button>

                                <div className="flex items-center gap-2 mb-4 p-3 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30">
                                    <BookOpen className="h-4 w-4 text-[#D4AF37]" />
                                    <span className="font-bold text-foreground">{selectedTurma.nome}</span>
                                    <span className="text-xs text-muted-foreground ml-1">· Ano letivo {selectedTurma.ano_letivo}</span>
                                </div>

                                {loadingAlunos ? (
                                    <div className="flex justify-center py-10">
                                        <Loader2 className="h-8 w-8 animate-spin text-[#D4AF37]" />
                                    </div>
                                ) : alunos.length === 0 ? (
                                    <div className="text-center py-10 text-muted-foreground">
                                        <Users className="h-10 w-10 mx-auto mb-2 opacity-40" />
                                        <p>Nenhum aluno nesta turma.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {alunos.map(aluno => (
                                            <motion.div
                                                key={aluno.id}
                                                initial={{ opacity: 0, y: 6 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                className="flex items-center justify-between p-4 rounded-xl bg-card border border-border hover:border-border/70 transition-colors"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <div className="h-9 w-9 rounded-full bg-muted flex items-center justify-center font-bold text-sm text-muted-foreground">
                                                        {aluno.nome.charAt(0).toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <p className="font-semibold text-foreground text-sm">{aluno.nome}</p>
                                                        <p className="text-xs text-muted-foreground">
                                                            Matrícula: <span className="font-mono">{aluno.matricula || '—'}</span>
                                                        </p>
                                                    </div>
                                                </div>
                                                <Button
                                                    id={`btn-lancar-${aluno.id}`}
                                                    size="sm"
                                                    onClick={() => setSelectedAluno(aluno)}
                                                    className="bg-[#D4AF37] hover:bg-[#c09b30] text-black font-bold gap-1.5 text-xs"
                                                >
                                                    <PlusCircle className="h-3.5 w-3.5" />
                                                    Lançar Registro
                                                </Button>
                                            </motion.div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* State: aluno selecionado → formulário de lançamento */}
                        {selectedTurma && selectedAluno && (
                            <FormLancamento
                                aluno={selectedAluno}
                                turmaId={selectedTurma.id}
                                professorId={professorId}
                                tenantId={tenantId}
                                onSuccess={() => {
                                    // Mantém o aluno selecionado — professor pode lançar mais
                                }}
                                onVoltar={() => setSelectedAluno(null)}
                            />
                        )}
                    </motion.div>
                )}

                {/* ── TAB: Histórico ──────────────────────────────────────── */}
                {activeTab === 'historico' && (
                    <motion.div
                        key="historico"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.2 }}
                    >
                        <div className="flex items-center justify-between mb-4">
                            <p className="text-sm text-muted-foreground">
                                Seus registros enviados — acompanhe o status de aprovação.
                            </p>
                            <button
                                onClick={fetchHistorico}
                                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-lg border border-border hover:bg-muted/40 transition-all"
                            >
                                <RefreshCw className="h-3.5 w-3.5" /> Atualizar
                            </button>
                        </div>

                        {/* Erro visível */}
                        {erroHistorico && (
                            <div className="flex items-start gap-3 p-4 mb-4 rounded-xl bg-red-500/10 border border-red-200 text-red-800">
                                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-semibold text-sm">Erro ao carregar histórico</p>
                                    <p className="text-xs mt-1">{erroHistorico}</p>
                                </div>
                            </div>
                        )}

                        {loadingHistorico ? (
                            <div className="flex justify-center py-10">
                                <Loader2 className="h-8 w-8 animate-spin text-[#D4AF37]" />
                            </div>
                        ) : historico.length === 0 && !erroHistorico ? (
                            <div className="text-center py-14 text-muted-foreground">
                                <ClipboardList className="h-12 w-12 mx-auto mb-3 opacity-30" />
                                <p className="font-semibold">Nenhum registro enviado ainda.</p>
                                <p className="text-sm mt-1">Vá a "Turmas & Alunos" e faça seu primeiro lançamento.</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {/* Desktop table */}
                                <div className="hidden md:block overflow-x-auto rounded-xl border border-border">
                                    <table className="w-full text-sm">
                                        <thead className="bg-muted/50">
                                            <tr>
                                                {['Data', 'Aluno', 'Tipo', 'Descrição', 'Status'].map(h => (
                                                    <th key={h} className="text-left p-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">{h}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {historico.map((ev, i) => (
                                                <motion.tr
                                                    key={ev.id}
                                                    initial={{ opacity: 0, x: -8 }}
                                                    animate={{ opacity: 1, x: 0 }}
                                                    transition={{ delay: i * 0.03 }}
                                                    className="border-t border-border hover:bg-muted/30 transition-colors"
                                                >
                                                    <td className="p-3 whitespace-nowrap text-muted-foreground text-xs font-mono">
                                                        {ev.created_at ? format(new Date(ev.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR }) : '—'}
                                                    </td>
                                                    <td className="p-3 font-semibold text-foreground">{ev.aluno_nome || '—'}</td>
                                                    <td className="p-3">
                                                        <span className={`inline-block px-2 py-0.5 rounded text-xs font-bold border ${tipoBadgeClass(ev.tipo)}`}>
                                                            {TIPO_INFO[ev.tipo]?.label || ev.tipo}
                                                        </span>
                                                    </td>
                                                    <td className="p-3 max-w-[260px]">
                                                        <p className="text-sm text-muted-foreground line-clamp-2" title={ev.descricao || ''}>
                                                            {ev.descricao || '—'}
                                                        </p>
                                                    </td>
                                                    <td className="p-3"><StatusBadge status={ev.status} /></td>
                                                </motion.tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Mobile cards */}
                                <div className="md:hidden space-y-3">
                                    {historico.map((ev, i) => (
                                        <motion.div
                                            key={ev.id}
                                            initial={{ opacity: 0, y: 8 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: i * 0.04 }}
                                            className="bg-card border border-border rounded-xl p-4 space-y-2"
                                        >
                                            <div className="flex justify-between items-start">
                                                <span className={`inline-block px-2 py-0.5 rounded text-xs font-bold border ${tipoBadgeClass(ev.tipo)}`}>
                                                    {TIPO_INFO[ev.tipo]?.label || ev.tipo}
                                                </span>
                                                <StatusBadge status={ev.status} />
                                            </div>
                                            <p className="font-bold text-foreground">{ev.aluno_nome || '—'}</p>
                                            {ev.descricao && (
                                                <p className="text-sm text-muted-foreground italic">"{ev.descricao}"</p>
                                            )}
                                            <p className="text-xs text-muted-foreground font-mono">
                                                {ev.created_at ? format(new Date(ev.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR }) : '—'}
                                            </p>
                                        </motion.div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </motion.div>
                )}

            </AnimatePresence>
        </div>
    );
}
