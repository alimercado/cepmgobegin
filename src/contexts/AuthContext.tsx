import { createContext, useContext, useEffect, useState, useRef, ReactNode } from 'react';
import { User, Session, AuthMFAGetAuthenticatorAssuranceLevelResponse } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

type AalData = AuthMFAGetAuthenticatorAssuranceLevelResponse['data'];

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAdmin: boolean;
  isMonitor: boolean;
  isProfessor: boolean;
  professorId: string | null;
  tenantId: string | null;
  aal: AalData | null;
  hasMfaEnabled: boolean;
  needsMfaVerification: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, nome: string) => Promise<{ error: Error | null }>;
  signUpProfessor: (cpf: string, birthDate: string, matricula: string, tenant_id: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshMfaStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isMonitor, setIsMonitor] = useState(false);
  const [isProfessor, setIsProfessor] = useState(false);
  const [professorId, setProfessorId] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [aal, setAal] = useState<AalData | null>(null);
  const [hasMfaEnabled, setHasMfaEnabled] = useState(false);
  const initializedRef = useRef(false);

  const checkRoles = async (userId: string) => {
    try {
      // 1. Get roles
      const { data: rolesData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);

      let roles: string[] = [];
      if (rolesData) {
        roles = rolesData.map(r => r.role.toLowerCase());
        setIsAdmin(roles.includes('admin'));
        setIsMonitor(roles.includes('monitor') || roles.includes('admin'));
        setIsProfessor(roles.includes('professor'));
      } else {
        setIsAdmin(false);
        setIsMonitor(false);
        setIsProfessor(false);
      }

      // 2. Get profile for tenant_id
      const { data: profile } = await supabase
        .from('profiles')
        .select('tenant_id')
        .eq('id', userId)
        .single();

      if (profile && (profile as any).tenant_id) {
        setTenantId((profile as any).tenant_id);

        // 3. If professor, get professor_id
        if (roles.includes('professor')) {
          const { data: professor } = await (supabase as any)
            .from('professores')
            .select('id')
            .eq('user_id', userId)
            .eq('tenant_id', (profile as any).tenant_id)
            .single();

          if (professor) {
            setProfessorId(professor.id);
          }
        }
      } else {
        setTenantId(null);
        setProfessorId(null);
      }
    } catch (error) {
      console.error('Error checking roles:', error);
      setIsAdmin(false);
      setIsMonitor(false);
      setIsProfessor(false);
      setTenantId(null);
      setProfessorId(null);
    }
  };

  const checkMfaStatus = async () => {
    try {
      const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aalData) {
        setAal(aalData);
      }

      const { data: factorsData } = await supabase.auth.mfa.listFactors();
      if (factorsData) {
        const hasVerifiedTotp = factorsData.totp?.some(f => f.status === 'verified') || false;
        setHasMfaEnabled(hasVerifiedTotp);
      }
    } catch (error) {
      console.error('Error checking MFA status:', error);
    }
  };

  const refreshMfaStatus = async () => {
    await checkMfaStatus();
  };

  // Verificar se precisa de verificação MFA
  const needsMfaVerification = hasMfaEnabled && aal?.currentLevel !== 'aal2';

  useEffect(() => {
    // Previne re-inicialização
    if (initializedRef.current) return;
    initializedRef.current = true;

    // Primeiro configura o listener ANTES de chamar getSession
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        console.log('Auth state change:', event);

        setSession(newSession);
        setUser(newSession?.user ?? null);

        if (newSession?.user) {
          // Usar setTimeout para evitar deadlock com Supabase
          setTimeout(async () => {
            await checkRoles(newSession.user.id);
            await checkMfaStatus();
            setLoading(false);
          }, 0);
        } else {
          setIsAdmin(false);
          setIsMonitor(false);
          setIsProfessor(false);
          setProfessorId(null);
          setTenantId(null);
          setAal(null);
          setHasMfaEnabled(false);
          setLoading(false);
        }
      }
    );

    // Depois busca a sessão existente
    supabase.auth.getSession().then(async ({ data: { session: existingSession } }) => {
      setSession(existingSession);
      setUser(existingSession?.user ?? null);

      if (existingSession?.user) {
        await checkRoles(existingSession.user.id);
        await checkMfaStatus();
      }

      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (identifier: string, password: string) => {
    setLoading(true);
    try {
      // Se não houver @, tratamos como usuário interno e concatenamos o domínio
      const email = identifier.includes('@') ? identifier : `${identifier.trim().toLowerCase()}@cmto.interno`;

      // Tentar login real no Supabase
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setLoading(false);
        return { error };
      }

      setLoading(false);
      return { error: null };

    } catch (err: any) {
      setLoading(false);
      return { error: err };
    }
  };

  const signUp = async (email: string, password: string, nome: string) => {
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
      });

      if (error) {
        setLoading(false);
        return { error };
      }

      if (!error && data.user) {
        // Criar perfil
        await supabase.from('profiles').insert({
          id: data.user.id,
          email,
          nome,
        });

        // Adicionar role de monitor
        await supabase.from('user_roles').insert({
          user_id: data.user.id,
          role: 'monitor',
        });
      }

      setLoading(false);
      return { error: null };
    } catch (err: any) {
      setLoading(false);
      return { error: err };
    }
  };

  const signUpProfessor = async (cpf: string, birthDate: string, matricula: string, tenant_id: string) => {
    setLoading(true);
    try {
      const email = `${cpf.trim()}@prof.local`;
      const password = birthDate; // Format usually yyyy-mm-dd

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
      });

      if (error) {
        setLoading(false);
        return { error };
      }

      if (data.user) {
        // Create profile
        const { error: profileError } = await supabase.from('profiles').insert({
          id: data.user.id,
          email,
          nome: 'PROFESSOR',
          matricula,
          tenant_id,
          tipo: 'PROFESSOR',
        } as any);

        if (profileError) throw profileError;

        // Create role
        const { error: roleError } = await supabase.from('user_roles').insert({
          user_id: data.user.id,
          role: 'professor' as any,
          tenant_id,
        } as any);

        if (roleError) throw roleError;
      }

      setLoading(false);
      return { error: null };
    } catch (err: any) {
      setLoading(false);
      return { error: err };
    }
  };
  streams: []

  const signOut = async () => {
    setLoading(true);
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setIsAdmin(false);
    setIsMonitor(false);
    setIsProfessor(false);
    setProfessorId(null);
    setTenantId(null);
    setAal(null);
    setHasMfaEnabled(false);
    setLoading(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        isAdmin,
        isMonitor,
        isProfessor,
        professorId,
        tenantId,
        aal,
        hasMfaEnabled,
        needsMfaVerification,
        signIn,
        signUp,
        signUpProfessor,
        signOut,
        refreshMfaStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
