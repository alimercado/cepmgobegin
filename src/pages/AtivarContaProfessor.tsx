import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { ShieldCheck, Loader2, Lock, Mail, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function AtivarContaProfessor() {
    const navigate = useNavigate();
    const { toast } = useToast();

    const [email, setEmail] = useState('');
    const [senha, setSenha] = useState('');
    const [confirmar, setConfirmar] = useState('');
    const [showSenha, setShowSenha] = useState(false);
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);

    const handleAtivar = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!email.trim() || !senha || !confirmar) {
            toast({ title: 'Preencha todos os campos.', variant: 'destructive' });
            return;
        }
        if (senha.length < 6) {
            toast({ title: 'A senha deve ter pelo menos 6 caracteres.', variant: 'destructive' });
            return;
        }
        if (senha !== confirmar) {
            toast({ title: 'As senhas não coincidem.', variant: 'destructive' });
            return;
        }

        setLoading(true);
        try {
            const emailNorm = email.trim().toLowerCase();

            // 1. Verificar registro do professor no banco
            const { data: profCheck, error: checkErr } = await (supabase as any)
                .from('professores')
                .select('id, nome, user_id')
                .eq('email', emailNorm)
                .maybeSingle();

            if (checkErr) throw checkErr;

            if (!profCheck) {
                toast({
                    title: 'Email não encontrado.',
                    description: 'Este email não foi cadastrado pelo administrador. Verifique e tente novamente.',
                    variant: 'destructive',
                });
                setLoading(false);
                return;
            }

            if (profCheck.user_id) {
                toast({
                    title: 'Conta já ativada.',
                    description: 'Esta conta já foi ativada. Use a tela de login para entrar.',
                    variant: 'destructive',
                });
                setLoading(false);
                return;
            }

            // 2. Criar usuário no Auth (email já confirmado pois Supabase está sem confirmação)
            const { data: authData, error: signUpError } = await supabase.auth.signUp({
                email: emailNorm,
                password: senha,
            });

            if (signUpError) throw signUpError;
            if (!authData.user) throw new Error('Não foi possível criar o usuário. Tente novamente.');

            const userId = authData.user.id;

            // 3. Inserir perfil
            await supabase.from('profiles').upsert({
                id: userId,
                email: emailNorm,
                nome: profCheck.nome,
            } as any);

            // 4. Inserir role professor
            await supabase.from('user_roles').insert({
                user_id: userId,
                role: 'professor' as any,
            } as any);

            // 5. Chamar RPC para vincular user_id ao registro do professor
            const { error: rpcError } = await (supabase as any).rpc('vincular_professor_ao_login');
            if (rpcError) {
                console.warn('RPC vincular_professor_ao_login:', rpcError.message);
                // Fallback manual: tenta via UPDATE direto
                await (supabase as any)
                    .from('professores')
                    .update({ user_id: userId })
                    .eq('id', profCheck.id)
                    .is('user_id', null);
            }

            // 6. Fazer logout para que o professor faça login formal e AuthContext carregue roles
            await supabase.auth.signOut();

            setSuccess(true);
        } catch (err: any) {
            console.error(err);
            toast({
                title: 'Erro ao ativar conta.',
                description: err?.message || 'Verifique seus dados e tente novamente.',
                variant: 'destructive',
            });
        }
        setLoading(false);
    };

    if (success) {
        return (
            <div className="min-h-screen bg-hero-gradient flex items-center justify-center p-4">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="w-full max-w-md text-center"
                >
                    <div className="card-military p-10 bg-card/95 backdrop-blur-md border-t-0 border-b-4 border-b-olive shadow-2xl">
                        <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ type: 'spring', delay: 0.2 }}
                            className="h-16 w-16 rounded-full bg-green-500/15 flex items-center justify-center mx-auto mb-4"
                        >
                            <CheckCircle2 className="h-9 w-9 text-green-600" />
                        </motion.div>
                        <h2 className="text-2xl font-bold font-serif text-foreground mb-2">
                            Conta Ativada!
                        </h2>
                        <p className="text-muted-foreground mb-6 text-sm">
                            Sua conta foi criada com sucesso. Você já pode fazer login no sistema.
                        </p>
                        <Button
                            id="btn-ir-login"
                            onClick={() => navigate('/login')}
                            className="bg-[#D4AF37] hover:bg-[#c09b30] text-black font-bold w-full"
                        >
                            Ir para o Login
                        </Button>
                    </div>
                </motion.div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-hero-gradient flex items-center justify-center p-4">
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="w-full max-w-md"
            >
                <div className="text-center mb-8">
                    <div className="h-16 w-16 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center mx-auto mb-4">
                        <ShieldCheck className="h-8 w-8 text-[#D4AF37]" />
                    </div>
                    <h1 className="text-3xl font-serif font-bold text-gold">Ativação de Conta</h1>
                    <p className="text-secondary-foreground/60 mt-1 text-sm">
                        Primeiro acesso — Professores
                    </p>
                </div>

                <div className="card-military p-8 bg-card/95 backdrop-blur-md border-t-0 border-b-4 border-b-olive shadow-2xl">
                    <p className="text-sm text-muted-foreground mb-6 text-center">
                        Insira o email que o administrador cadastrou para você e defina sua senha de acesso.
                    </p>

                    <form onSubmit={handleAtivar} className="space-y-5">
                        {/* Email */}
                        <div className="space-y-1.5">
                            <label className="text-sm font-semibold text-foreground flex items-center gap-2">
                                <Mail className="h-4 w-4 text-[#D4AF37]" /> Email cadastrado
                            </label>
                            <Input
                                id="input-email-ativacao"
                                type="email"
                                placeholder="professor@escola.edu.br"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                className="bg-muted/50"
                            />
                        </div>

                        {/* Senha */}
                        <div className="space-y-1.5">
                            <label className="text-sm font-semibold text-foreground flex items-center gap-2">
                                <Lock className="h-4 w-4 text-[#D4AF37]" /> Nova senha
                            </label>
                            <div className="relative">
                                <Input
                                    id="input-senha-ativacao"
                                    type={showSenha ? 'text' : 'password'}
                                    placeholder="Mínimo 6 caracteres"
                                    value={senha}
                                    onChange={(e) => setSenha(e.target.value)}
                                    required
                                    className="bg-muted/50 pr-10"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowSenha((v) => !v)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                >
                                    {showSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                            </div>
                        </div>

                        {/* Confirmar */}
                        <div className="space-y-1.5">
                            <label className="text-sm font-semibold text-foreground flex items-center gap-2">
                                <Lock className="h-4 w-4 text-[#D4AF37]" /> Confirmar senha
                            </label>
                            <Input
                                id="input-confirmar-senha"
                                type={showSenha ? 'text' : 'password'}
                                placeholder="Repita a senha"
                                value={confirmar}
                                onChange={(e) => setConfirmar(e.target.value)}
                                required
                                className="bg-muted/50"
                            />
                        </div>

                        <Button
                            id="btn-ativar-conta"
                            type="submit"
                            disabled={loading}
                            className="w-full bg-[#D4AF37] hover:bg-[#c09b30] text-black font-bold py-6"
                        >
                            {loading ? (
                                <Loader2 className="h-5 w-5 animate-spin" />
                            ) : (
                                <span className="flex items-center gap-2">
                                    <ShieldCheck className="h-5 w-5" /> Ativar Minha Conta
                                </span>
                            )}
                        </Button>

                        <Button
                            type="button"
                            variant="ghost"
                            onClick={() => navigate('/login')}
                            className="w-full text-muted-foreground"
                        >
                            Já tenho conta — Fazer Login
                        </Button>
                    </form>
                </div>

                <p className="text-center mt-6 text-xs text-secondary-foreground/40 uppercase tracking-widest font-bold">
                    SISTEMA PROTEGIDO POR CRIPTOGRAFIA DE GRAU MILITAR
                </p>
            </motion.div>
        </div>
    );
}
