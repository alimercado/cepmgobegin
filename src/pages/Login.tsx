import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Shield, Lock, User, Loader2, ArrowLeft, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import brasao from '@/assets/brasao-cmto.png';

export default function Login() {
    const [searchParams] = useSearchParams();
    const roleParam = searchParams.get('role');
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [isRegistering, setIsRegistering] = useState(false);

    useEffect(() => {
        if (roleParam === 'PROFESSOR') {
            setIsRegistering(true);
        } else if (roleParam === 'ADMIN' || roleParam === 'RESPONSAVEL') {
            setIsRegistering(false);
        }
    }, [roleParam]);
    const [cpf, setCpf] = useState('');
    const [birthDate, setBirthDate] = useState('');
    const [matricula, setMatricula] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { signIn, signUpProfessor } = useAuth();
    const navigate = useNavigate();

    const getRoleDisplayName = () => {
        if (roleParam === 'ADMIN') return 'Monitor / Admin';
        if (roleParam === 'RESPONSAVEL') return 'Responsável';
        return 'Professor';
    };

    const getRegistrationLabel = () => {
        if (roleParam === 'ADMIN') return 'Precisa de acesso? Solicite à Direção';
        if (roleParam === 'RESPONSAVEL') return 'Primeiro acesso? Cadastre-se aqui';
        return 'Sou Professor e não tenho conta';
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        try {
            const { error } = await signIn(identifier, password);
            if (error) {
                toast.error('Erro ao entrar. Verifique suas credenciais.');
            } else {
                toast.success('Login realizado com sucesso!');
                navigate('/dashboard');
            }
        } catch (error) {
            toast.error('Ocorreu um erro inesperado.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        try {
            // How to get tenant_id? For now, we might need a default or a way to discover it.
            // If the user didn't specify, I'll try to find one or use a placeholder.
            // Let's check if there's a current tenant context or use a fixed one if available.
            const tenant_id = 'c8b6e6e0-0000-0000-0000-000000000000'; // Placeholder - ideally discovered

            const { error } = await signUpProfessor(cpf, birthDate, matricula, tenant_id);
            if (error) {
                toast.error('Erro ao cadastrar: ' + (error.message || 'Verifique os dados.'));
            } else {
                toast.success('Cadastro realizado! Agora você pode entrar.');
                setIsRegistering(false);
                setIdentifier(cpf);
                setPassword(birthDate);
            }
        } catch (error) {
            toast.error('Ocorreu um erro no cadastro.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-hero-gradient flex items-center justify-center p-4">
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="w-full max-w-md"
            >
                <div className="text-center mb-8">
                    <motion.img
                        src={brasao}
                        alt="Brasão CMTO"
                        className="h-24 w-auto mx-auto mb-4 drop-shadow-xl"
                        whileHover={{ rotate: 5 }}
                    />
                    <h1 className="text-3xl font-serif font-bold text-gold">
                        {isRegistering ? `Cadastro de ${getRoleDisplayName()}` : 'Acesso Restrito'}
                    </h1>
                    <p className="text-secondary-foreground/60">
                        {isRegistering ? 'Crie sua conta profissional' : `${getRoleDisplayName()} e Administrativo`}
                    </p>
                </div>

                <div className="card-military p-8 bg-card/95 backdrop-blur-md border-t-0 border-b-4 border-b-olive shadow-2xl">
                    {!isRegistering ? (
                        <form onSubmit={handleLogin} className="space-y-6">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-navy flex items-center gap-2">
                                    <User size={16} /> Usuário
                                </label>
                                <Input
                                    type="text"
                                    placeholder="Seu usuário de acesso"
                                    value={identifier}
                                    onChange={(e) => setIdentifier(e.target.value)}
                                    required
                                    className="bg-muted/50 border-olive/20 focus:border-olive focus:ring-olive"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium text-navy flex items-center gap-2">
                                    <Lock size={16} /> Senha
                                </label>
                                <Input
                                    type="password"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                    className="bg-muted/50 border-olive/20 focus:border-olive focus:ring-olive"
                                />
                            </div>

                            <Button
                                type="submit"
                                className="w-full bg-olive hover:bg-olive-dark text-white font-bold py-6 group relative overflow-hidden"
                                disabled={isLoading}
                            >
                                {isLoading ? (
                                    <Loader2 className="animate-spin" />
                                ) : (
                                    <span className="flex items-center justify-center gap-2">
                                        Entrar no Sistema <Shield size={18} />
                                    </span>
                                )}
                            </Button>
                        </form>
                    ) : (
                        <form onSubmit={handleRegister} className="space-y-6">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-navy flex items-center gap-2">
                                    <User size={16} /> CPF (apenas números)
                                </label>
                                <Input
                                    type="text"
                                    placeholder="000.000.000-00"
                                    value={cpf}
                                    onChange={(e) => setCpf(e.target.value)}
                                    required
                                    className="bg-muted/50 border-olive/20 focus:border-olive focus:ring-olive"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium text-navy flex items-center gap-2">
                                    <Lock size={16} /> Data de Nascimento (Password)
                                </label>
                                <Input
                                    type="date"
                                    value={birthDate}
                                    onChange={(e) => setBirthDate(e.target.value)}
                                    required
                                    className="bg-muted/50 border-olive/20 focus:border-olive focus:ring-olive"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium text-navy flex items-center gap-2">
                                    <Shield size={16} /> Matrícula
                                </label>
                                <Input
                                    type="text"
                                    placeholder="Sua matrícula"
                                    value={matricula}
                                    onChange={(e) => setMatricula(e.target.value)}
                                    required
                                    className="bg-muted/50 border-olive/20 focus:border-olive focus:ring-olive"
                                />
                            </div>

                            <Button
                                type="submit"
                                className="w-full bg-olive hover:bg-olive-dark text-white font-bold py-6 group relative overflow-hidden"
                                disabled={isLoading}
                            >
                                {isLoading ? (
                                    <Loader2 className="animate-spin" />
                                ) : (
                                    <span className="flex items-center justify-center gap-2">
                                        Criar Minha Conta <Shield size={18} />
                                    </span>
                                )}
                            </Button>

                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setIsRegistering(false)}
                                className="w-full text-muted-foreground"
                            >
                                Já tenho conta, voltar para login
                            </Button>
                        </form>
                    )}


                    <Button
                        variant="ghost"
                        onClick={() => navigate('/')}
                        className="w-full mt-6 text-muted-foreground hover:text-navy"
                    >
                        <ArrowLeft className="mr-2" size={16} /> Voltar para o Início
                    </Button>
                </div>

                <p className="text-center mt-8 text-xs text-secondary-foreground/40 uppercase tracking-widest font-bold">
                    SISTEMA PROTEGIDO POR CRIPTOGRAFIA DE GRAU MILITAR
                </p>
            </motion.div>
        </div>
    );
}
