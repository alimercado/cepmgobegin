import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Shield, Users, UserRound, ArrowRight, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import brasao from '@/assets/brasao-cepmgo.png';

export default function Landing() {
    const navigate = useNavigate();

    const roles = [
        {
            id: 'ADMIN',
            title: 'Monitores / Admin',
            description: 'Acesso restrito ao corpo docente e administrativo para gestão escolar.',
            icon: Shield,
            color: 'bg-olive',
            hoverColor: 'hover:bg-olive-light'
        },
        {
            id: 'ALUNO',
            title: 'Portal da Família',
            description: 'Acompanhamento do desempenho, frequência e comportamento do aluno.',
            icon: Users,
            color: 'bg-navy',
            hoverColor: 'hover:bg-navy-light'
        },
        {
            id: 'PROFESSOR',
            title: 'Portal do Professor - CEPMGO', // Changed from 'Portal do Professor'
            description: 'Lançamento de ocorrências, acompanhamento de turmas e diário de classe.',
            icon: GraduationCap,
            color: 'bg-gold',
            hoverColor: 'hover:bg-gold-light'
        }
    ];

    const handlePortalAccess = (role: string) => {
        if (role === 'ALUNO') {
            navigate('/pais');
        } else {
            navigate(`/login?role=${role}`);
        }
    };

    return (
        <div className="min-h-screen bg-hero-gradient flex flex-col items-center justify-center p-4">
            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-center mb-12"
            >
                <img src={brasao} alt="Brasão CEPMGO" className="h-32 w-auto mx-auto mb-6 drop-shadow-2xl animate-float" />
                <h1 className="text-4xl md:text-5xl font-serif font-bold text-gold mb-2 text-glow-gold">CEPMGO</h1>
                <p className="text-secondary-foreground/80 text-lg max-w-2xl mx-auto">
                    Colégio Militar do Tocantins
                    <br />Sistema de Gestão Escolar Militar
                </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto mt-10">
                {roles.map((role, index) => (
                    <motion.div
                        key={role.title}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.1 }}
                        onClick={() => handlePortalAccess(role.id)}
                        className="card-military p-8 bg-card/95 backdrop-blur-md border-b-4 border-b-accent shadow-xl hover:shadow-2xl transition-all cursor-pointer group flex flex-col h-full"
                    >
                        <div className="flex-1">
                            <div className="mb-6 flex justify-center">
                                <div className="p-4 rounded-2xl bg-navy/5 text-navy group-hover:bg-accent group-hover:text-white transition-all transform group-hover:rotate-6">
                                    <role.icon size={40} />
                                </div>
                            </div>

                            <h3 className="text-xl font-serif font-bold text-navy mb-3 text-center">
                                {role.title}
                            </h3>
                            <p className="text-secondary-foreground/60 text-sm text-center mb-8 leading-relaxed">
                                {role.description}
                            </p>
                        </div>

                        <Button
                            className="w-full bg-navy group-hover:bg-accent text-white font-bold py-6 transition-colors"
                            onClick={(e) => { e.stopPropagation(); handlePortalAccess(role.id); }}
                        >
                            Acessar Portal
                            <ArrowRight className="ml-2 group-hover:translate-x-1 transition-transform" />
                        </Button>
                    </motion.div>
                ))}
            </div>

            <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1 }}
                className="mt-12 text-sm text-secondary-foreground/60"
            >
                © 2026 CEPMGO | by Cândigo, Magalhães & Araújo-Todos os direitos reservados
            </motion.p>
        </div>
    );
}
