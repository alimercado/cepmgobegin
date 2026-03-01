import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
    UserPlus,
    Loader2,
    CheckCircle2,
    XCircle,
    Pencil,
    BookOpen,
    Save,
    X,
    Users2,
    ChevronDown,
    ChevronUp,
    Clock,
    Eye,
    EyeOff,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';

interface Turma {
    id: string;
    nome: string;
    ano_letivo: number;
}

interface Professor {
    id: string;
    user_id: string | null;
    nome: string;
    email: string | null;
    ativo: boolean;
    created_at: string;
    turmas: Turma[];
}

export default function GerenciarProfessores() {
    const { tenantId } = useAuth();
    const { toast } = useToast();

    const [professores, setProfessores] = useState<Professor[]>([]);
    const [turmas, setTurmas] = useState<Turma[]>([]);
    const [loadingList, setLoadingList] = useState(true);

    // Modal de criar professor
    const [modalOpen, setModalOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [formNome, setFormNome] = useState('');
    const [formEmail, setFormEmail] = useState('');
    const [formSenha, setFormSenha] = useState('');
    const [showSenha, setShowSenha] = useState(false);
    const [formTurmas, setFormTurmas] = useState<string[]>([]);

    // Edição de turmas
    const [editingProfId, setEditingProfId] = useState<string | null>(null);
    const [editTurmas, setEditTurmas] = useState<string[]>([]);
    const [savingEdit, setSavingEdit] = useState(false);

    const fetchTurmas = useCallback(async () => {
        const { data } = await supabase
            .from('turmas')
            .select('id, nome, ano_letivo')
            .order('ano_letivo', { ascending: false });
        setTurmas(data || []);
    }, []);

    const fetchProfessores = useCallback(async () => {
        setLoadingList(true);
        try {
            const { data: profsData, error } = await (supabase as any)
                .from('professores')
                .select('id, user_id, nome, email, ativo, created_at')
                .order('nome');
            if (error) throw error;

            const profs: any[] = profsData || [];
            if (profs.length === 0) { setProfessores([]); setLoadingList(false); return; }

            const profIds = profs.map((p: any) => p.id);
            const { data: ptData } = await (supabase as any)
                .from('professor_turmas')
                .select('professor_id, turma_id')
                .in('professor_id', profIds);

            const { data: allTurmasData } = await supabase.from('turmas').select('id, nome, ano_letivo');
            const turmaMap = new Map<string, Turma>();
            (allTurmasData || []).forEach((t: any) => turmaMap.set(t.id, t));

            const turmasByProf = new Map<string, Turma[]>();
            (ptData || []).forEach((pt: any) => {
                if (!turmasByProf.has(pt.professor_id)) turmasByProf.set(pt.professor_id, []);
                const t = turmaMap.get(pt.turma_id);
                if (t) turmasByProf.get(pt.professor_id)!.push(t);
            });

            setProfessores(profs.map((p: any) => ({
                id: p.id,
                user_id: p.user_id ?? null,
                nome: p.nome,
                email: p.email ?? null,
                ativo: p.ativo !== false,
                created_at: p.created_at,
                turmas: turmasByProf.get(p.id) || [],
            })));
        } catch {
            toast({ title: 'Erro ao carregar professores.', variant: 'destructive' });
        }
        setLoadingList(false);
    }, [toast]);

    useEffect(() => { fetchTurmas(); fetchProfessores(); }, [fetchTurmas, fetchProfessores]);

    // ── Criar professor via Edge Function ─────────────────
    const handleCreateProfessor = async () => {
        if (!formNome.trim() || !formEmail.trim() || !formSenha.trim()) {
            toast({ title: 'Preencha nome, email e senha.', variant: 'destructive' });
            return;
        }
        if (formSenha.length < 6) {
            toast({ title: 'A senha deve ter pelo menos 6 caracteres.', variant: 'destructive' });
            return;
        }
        setCreating(true);
        try {
            // 1. Capturar sessão para obter o JWT (access_token)
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token;

            if (!token) {
                toast({
                    title: 'Acesso negado',
                    description: 'Você precisa estar logado como Admin para cadastrar professores.',
                    variant: 'destructive'
                });
                setCreating(false);
                return;
            }

            // 2. Montar payload conforme esperado pela Edge Function
            const payload = {
                nome: formNome.trim(),
                email: formEmail.trim().toLowerCase(),
                password: formSenha,
                turmas: formTurmas,
                ...(tenantId ? { tenant_id: tenantId } : {})
            };

            // 3. Invocar Edge Function com Header de Autorização explícito
            const { data, error } = await supabase.functions.invoke('create-professor', {
                body: payload,
                headers: {
                    Authorization: 'Bearer ' + token
                }
            });

            if (error) {
                console.error('[CreateProfessor] Erro no invoke:', error);
                throw error;
            }

            if (data?.error) {
                console.error('[CreateProfessor] Erro retornado pela função:', data.error);
                throw new Error(data.error);
            }

            toast({ title: `Professor "${formNome}" criado com sucesso!`, description: 'Compartilhe as credenciais com o professor.' });
            setModalOpen(false);
            setFormNome(''); setFormEmail(''); setFormSenha(''); setFormTurmas([]);
            fetchProfessores();
        } catch (err: any) {
            toast({ title: 'Erro ao criar professor.', description: err?.message || 'Tente novamente.', variant: 'destructive' });
        }
        setCreating(false);
    };

    const handleDesativar = async (prof: Professor) => {
        if (!confirm(`Desativar "${prof.nome}"?`)) return;
        const { error } = await (supabase as any).from('professores').update({ ativo: false }).eq('id', prof.id);
        if (error) toast({ title: 'Erro ao desativar.', variant: 'destructive' });
        else { toast({ title: `${prof.nome} desativado.` }); fetchProfessores(); }
    };

    const handleReativar = async (prof: Professor) => {
        const { error } = await (supabase as any).from('professores').update({ ativo: true }).eq('id', prof.id);
        if (error) toast({ title: 'Erro ao reativar.', variant: 'destructive' });
        else { toast({ title: `${prof.nome} reativado.` }); fetchProfessores(); }
    };

    const startEditTurmas = (prof: Professor) => { setEditingProfId(prof.id); setEditTurmas(prof.turmas.map(t => t.id)); };
    const cancelEditTurmas = () => { setEditingProfId(null); setEditTurmas([]); };

    const saveEditTurmas = async (prof: Professor) => {
        setSavingEdit(true);
        try {
            await (supabase as any).from('professor_turmas').delete().eq('professor_id', prof.id);
            if (editTurmas.length > 0)
                await (supabase as any).from('professor_turmas').insert(editTurmas.map(tid => ({ professor_id: prof.id, turma_id: tid })));
            toast({ title: 'Turmas atualizadas!' });
            setEditingProfId(null);
            fetchProfessores();
        } catch {
            toast({ title: 'Erro ao salvar turmas.', variant: 'destructive' });
        }
        setSavingEdit(false);
    };

    const toggleFormTurma = (id: string) => setFormTurmas(p => p.includes(id) ? p.filter(t => t !== id) : [...p, id]);
    const toggleEditTurma = (id: string) => setEditTurmas(p => p.includes(id) ? p.filter(t => t !== id) : [...p, id]);

    return (
        <div className="max-w-5xl mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30">
                        <Users2 className="h-6 w-6 text-[#D4AF37]" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold font-serif text-foreground">Gerenciar Professores</h1>
                        <p className="text-xs text-muted-foreground">Cadastro com acesso imediato — acesso restrito a Admin / Monitor</p>
                    </div>
                </div>
                <Button id="btn-novo-professor" onClick={() => setModalOpen(true)} className="bg-[#D4AF37] hover:bg-[#c09b30] text-black font-bold gap-2">
                    <UserPlus className="h-4 w-4" /> Novo Professor
                </Button>
            </div>

            {/* Lista */}
            {loadingList ? (
                <div className="flex justify-center py-14"><Loader2 className="h-8 w-8 animate-spin text-[#D4AF37]" /></div>
            ) : professores.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground">
                    <Users2 className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p className="font-semibold">Nenhum professor cadastrado ainda.</p>
                    <p className="text-sm mt-1">Clique em "Novo Professor" para começar.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    <AnimatePresence>
                        {professores.map((prof, i) => (
                            <motion.div key={prof.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                                className="bg-card border border-border rounded-xl overflow-hidden">
                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4">
                                    <div className="flex items-center gap-3">
                                        <div className="h-10 w-10 rounded-full bg-[#D4AF37]/15 flex items-center justify-center font-bold text-[#D4AF37] text-sm shrink-0">
                                            {prof.nome.charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                            <p className="font-bold text-foreground">{prof.nome}</p>
                                            <p className="text-xs text-muted-foreground">{prof.email || '—'}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        {prof.user_id ? (
                                            <Badge className="bg-blue-500/15 text-blue-700 border-blue-300 gap-1"><CheckCircle2 className="h-3 w-3" /> Conta ativa</Badge>
                                        ) : (
                                            <Badge className="bg-yellow-500/15 text-yellow-700 border-yellow-300 gap-1"><Clock className="h-3 w-3" /> Sem conta</Badge>
                                        )}
                                        {prof.ativo ? (
                                            <Badge className="bg-green-500/15 text-green-700 border-green-300 gap-1"><CheckCircle2 className="h-3 w-3" /> Ativo</Badge>
                                        ) : (
                                            <Badge className="bg-red-500/15 text-red-700 border-red-300 gap-1"><XCircle className="h-3 w-3" /> Inativo</Badge>
                                        )}
                                        <Button id={`btn-edit-turmas-${prof.id}`} size="sm" variant="outline"
                                            onClick={() => editingProfId === prof.id ? cancelEditTurmas() : startEditTurmas(prof)}
                                            className="gap-1.5 text-xs">
                                            <Pencil className="h-3.5 w-3.5" /> Editar Turmas
                                            {editingProfId === prof.id ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                                        </Button>
                                        {prof.ativo ? (
                                            <Button id={`btn-desativar-${prof.id}`} size="sm" variant="outline" onClick={() => handleDesativar(prof)}
                                                className="gap-1.5 text-xs text-red-600 border-red-300 hover:bg-red-50">
                                                <XCircle className="h-3.5 w-3.5" /> Desativar
                                            </Button>
                                        ) : (
                                            <Button id={`btn-reativar-${prof.id}`} size="sm" variant="outline" onClick={() => handleReativar(prof)}
                                                className="gap-1.5 text-xs text-green-600 border-green-300 hover:bg-green-50">
                                                <CheckCircle2 className="h-3.5 w-3.5" /> Reativar
                                            </Button>
                                        )}
                                    </div>
                                </div>
                                <div className="border-t border-border px-4 py-3 bg-muted/20">
                                    {editingProfId === prof.id ? (
                                        <div className="space-y-3">
                                            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Selecione as turmas vinculadas:</p>
                                            <div className="flex flex-wrap gap-2">
                                                {turmas.map(turma => {
                                                    const sel = editTurmas.includes(turma.id);
                                                    return (
                                                        <button key={turma.id} id={`edit-turma-${turma.id}`} onClick={() => toggleEditTurma(turma.id)}
                                                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${sel ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-transparent text-muted-foreground border-border hover:border-[#D4AF37]/50'}`}>
                                                            <BookOpen className="h-3 w-3" />{turma.nome}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                            <div className="flex gap-2 pt-1">
                                                <Button id={`btn-save-turmas-${prof.id}`} size="sm" onClick={() => saveEditTurmas(prof)} disabled={savingEdit}
                                                    className="bg-[#D4AF37] hover:bg-[#c09b30] text-black font-bold gap-1.5 text-xs">
                                                    {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Salvar Turmas
                                                </Button>
                                                <Button size="sm" variant="ghost" onClick={cancelEditTurmas} className="gap-1.5 text-xs">
                                                    <X className="h-3.5 w-3.5" /> Cancelar
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs text-muted-foreground font-semibold mr-1">Turmas:</span>
                                            {prof.turmas.length === 0 ? (
                                                <span className="text-xs text-muted-foreground italic">Nenhuma turma vinculada</span>
                                            ) : (
                                                prof.turmas.map(t => (
                                                    <span key={t.id} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30">
                                                        <BookOpen className="h-3 w-3" />{t.nome}
                                                    </span>
                                                ))
                                            )}
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </div>
            )}

            {/* Modal Criar Professor */}
            <Dialog open={modalOpen} onOpenChange={(v) => { if (!v && !creating) setModalOpen(false); }}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <UserPlus className="h-5 w-5 text-[#D4AF37]" /> Cadastrar Novo Professor
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 mt-2">
                        <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-200 text-xs text-blue-700">
                            O professor receberá email + senha provisória definida aqui e poderá logar imediatamente.
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-sm font-semibold text-foreground">Nome completo <span className="text-destructive">*</span></label>
                            <Input id="input-nome-professor" placeholder="Ex: Maj. João da Silva" value={formNome} onChange={e => setFormNome(e.target.value)} />
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-sm font-semibold text-foreground">Email <span className="text-destructive">*</span></label>
                            <Input id="input-email-professor" type="email" placeholder="professor@escola.edu.br" value={formEmail} onChange={e => setFormEmail(e.target.value)} />
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-sm font-semibold text-foreground">Senha provisória <span className="text-destructive">*</span></label>
                            <div className="relative">
                                <Input id="input-senha-professor" type={showSenha ? 'text' : 'password'} placeholder="Mínimo 6 caracteres" value={formSenha} onChange={e => setFormSenha(e.target.value)} className="pr-10" />
                                <button type="button" onClick={() => setShowSenha(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                                    {showSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                            </div>
                            <p className="text-xs text-muted-foreground">Compartilhe com o professor. Ele poderá alterar após o primeiro acesso.</p>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-semibold text-foreground">Turmas vinculadas</label>
                            {turmas.length === 0 ? (
                                <p className="text-xs text-muted-foreground italic">Nenhuma turma disponível.</p>
                            ) : (
                                <div className="flex flex-wrap gap-2 p-3 rounded-lg border border-border bg-muted/20">
                                    {turmas.map(turma => {
                                        const sel = formTurmas.includes(turma.id);
                                        return (
                                            <button key={turma.id} id={`form-turma-${turma.id}`} type="button" onClick={() => toggleFormTurma(turma.id)}
                                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${sel ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'bg-transparent text-muted-foreground border-border hover:border-[#D4AF37]/50'}`}>
                                                <BookOpen className="h-3 w-3" />{turma.nome}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-border">
                            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={creating}>Cancelar</Button>
                            <Button id="btn-criar-professor" onClick={handleCreateProfessor} disabled={creating}
                                className="bg-[#D4AF37] hover:bg-[#c09b30] text-black font-bold gap-2">
                                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                                Criar Professor
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
