import React, { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, UserPlus, Eye, EyeOff } from 'lucide-react';

interface CreateProfessorFormProps {
    onSuccess?: () => void;
    onCancel?: () => void;
    tenantId?: string | null;
}

/**
 * Componente: CreateProfessorForm
 * 
 * Finalidade: Cadastrar um novo professor chamando a Edge Function 'create-professor'
 * de forma segura, garantindo que o JWT (access_token) seja enviado no header.
 */
export const CreateProfessorForm: React.FC<CreateProfessorFormProps> = ({ onSuccess, onCancel, tenantId }) => {
    const { toast } = useToast();

    // Estados do formulário
    const [nome, setNome] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    /**
     * Função handleSubmit:
     * Implementa a chamada segura para a Edge Function.
     */
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Validação básica frontend
        if (!nome.trim() || !email.trim() || !password.trim()) {
            toast({ title: 'Preencha todos os campos obrigatórios.', variant: 'destructive' });
            return;
        }

        if (password.length < 6) {
            toast({ title: 'A senha deve ter pelo menos 6 caracteres.', variant: 'destructive' });
            return;
        }

        setLoading(true);

        try {
            // 1. Recuperar o access_token do usuário logado (Admin)
            // O dashboard exige Verify JWT = ON, então precisamos do token de quem está logado.
            const { data: { session }, error: sessionError } = await supabase.auth.getSession();

            if (sessionError || !session?.access_token) {
                console.error('[CreateProfessorForm] Erro de autenticação:', sessionError);
                toast({
                    title: 'Erro de Autenticação',
                    description: 'Sessão inválida. Por favor, faça login como ADMIN novamente.',
                    variant: 'destructive'
                });
                setLoading(false);
                return;
            }

            // 2. Chamar a Edge Function de forma segura usando supabase.functions.invoke
            const { data, error } = await supabase.functions.invoke('create-professor', {
                body: {
                    email: email.trim().toLowerCase(),
                    password: password,
                    nome: nome.trim(),
                    tenant_id: tenantId,
                    // Turmas podem ser passadas aqui se houver um seletor no form
                },
                // Requisito obrigatório: Authorization: Bearer <token>
                headers: {
                    Authorization: `Bearer ${session.access_token}`
                }
            });

            // 3. Tratar erros de rede ou de invocação do Supabase
            if (error) {
                console.error('[CreateProfessorForm] Erro na requisição:', error);
                throw error;
            }

            // 4. Tratar erros de lógica retornados pela própria Edge Function
            if (data?.error) {
                console.error('[CreateProfessorForm] Erro da função:', data.error);
                throw new Error(data.error);
            }

            // 5. Sucesso: Feedback e limpeza
            toast({
                title: 'Professor criado!',
                description: `O acesso para ${nome} foi gerado com sucesso.`
            });

            // Limpar form
            setNome('');
            setEmail('');
            setPassword('');

            // Callback de sucesso (ex: fechar modal ou atualizar lista)
            if (onSuccess) onSuccess();

        } catch (err: any) {
            toast({
                title: 'Erro ao criar professor',
                description: err.message || 'Ocorreu um erro inesperado.',
                variant: 'destructive'
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div className="space-y-1.5">
                <label className="text-sm font-semibold">Nome completo</label>
                <Input
                    placeholder="Ex: Prof. João da Silva"
                    value={nome}
                    onChange={e => setNome(e.target.value)}
                    disabled={loading}
                />
            </div>

            <div className="space-y-1.5">
                <label className="text-sm font-semibold">E-mail</label>
                <Input
                    type="email"
                    placeholder="professor@escola.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    disabled={loading}
                />
            </div>

            <div className="space-y-1.5">
                <label className="text-sm font-semibold">Senha provisória</label>
                <div className="relative">
                    <Input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Mínimo 6 caracteres"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        disabled={loading}
                        className="pr-10"
                    />
                    <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                </div>
            </div>

            <div className="flex justify-end gap-2 pt-4">
                {onCancel && (
                    <Button variant="outline" type="button" onClick={onCancel} disabled={loading}>
                        Cancelar
                    </Button>
                )}
                <Button
                    type="submit"
                    disabled={loading}
                    className="bg-[#D4AF37] hover:bg-[#c09b30] text-black font-bold gap-2"
                >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                    Criar Professor
                </Button>
            </div>
        </form>
    );
};
