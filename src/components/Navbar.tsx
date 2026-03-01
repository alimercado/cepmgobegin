import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  Users,
  BookOpen,
  FileText,
  Calendar,
  Cake,
  Shield,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  FileSearch,
  Settings,
  ChevronRight,
  GraduationCap,
  Users2,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import brasao from '@/assets/brasao-cepmgo.png';

export function Navbar() {
  const { isAdmin, isMonitor, isProfessor, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const navItems = [
    { path: '/dashboard', label: 'Início', icon: LayoutDashboard, always: true },
    { path: '/alunos', label: 'Alunos', icon: Users, always: true },
    { path: '/turmas', label: 'Turmas', icon: BookOpen, always: true },
    { path: '/relatorios', label: 'Relatórios', icon: FileText, always: true },
    { path: '/manual', label: 'Manual do Aluno', icon: FileSearch, always: true },
    { path: '/agenda', label: 'Agenda', icon: Calendar, always: true },
    { path: '/aniversariantes', label: 'Aniversariantes', icon: Cake, always: true },
    { path: '/settings', label: 'Configurações', icon: Settings, always: true },
    { path: '/administracao', label: 'Administração', icon: Shield, showIf: isAdmin },
    { path: '/seguranca', label: 'Segurança', icon: ShieldCheck, showIf: isAdmin },
    { path: '/admin/professores', label: 'Professores', icon: Users2, showIf: isMonitor },
    { path: '/professor/anotacoes', label: 'Portal Professor', icon: GraduationCap, showIf: isProfessor },
  ];

  const allItems = navItems.filter(item => item.always || item.showIf);

  return (
    <nav className="navbar-military">
      <div className="container mx-auto px-2 sm:px-4">
        <div className="flex items-center justify-between h-14 sm:h-16">
          {/* Logo with Tooltip */}
          <Link to="/dashboard" className="flex items-center gap-2 shrink-0 group relative">
            <motion.img
              src={brasao}
              alt="Brasão CEPMGO"
              className="h-9 sm:h-11 w-auto"
              whileHover={{ scale: 1.05 }}
              transition={{ type: 'spring', stiffness: 300 }}
            />
            <span className="hidden sm:block text-base font-serif font-bold text-[#D4AF37]">
              CEPMGO-I
            </span>
            {/* Tooltip */}
            <div className="absolute left-0 top-full mt-2 hidden group-hover:block z-50">
              <div className="bg-card border border-accent shadow-lg rounded-md px-3 py-2 text-xs text-foreground whitespace-nowrap">
                <p className="font-semibold text-accent">CEPMGO-I  Unidade I</p>
                <p className="text-muted-foreground">Goiânia-GO</p>
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden xl:flex items-center gap-0.5">
            {allItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;

              return (
                <Link key={item.path} to={item.path}>
                  <motion.div
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all duration-200 ${isActive
                      ? 'bg-[#D4AF37]/20 text-[#D4AF37]'
                      : 'text-gray-200 hover:bg-white/10 hover:text-[#D4AF37]'
                      }`}
                    whileHover={{ scale: 1.02, boxShadow: '0 0 10px rgba(212, 175, 55, 0.3)' }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </motion.div>
                </Link>
              );
            })}

            <Button
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              className="ml-2 text-red-400 hover:text-red-300 hover:bg-red-500/10 text-xs px-2.5 py-1.5 h-auto"
            >
              <LogOut className="h-3.5 w-3.5 mr-1.5" />
              Sair
            </Button>
          </div>

          {/* Tablet Navigation (smaller screens) */}
          <div className="hidden lg:flex xl:hidden items-center gap-0.5">
            {allItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;

              return (
                <Link key={item.path} to={item.path} title={item.label}>
                  <motion.div
                    className={`flex items-center justify-center p-2 rounded-md transition-all duration-200 ${isActive
                      ? 'bg-[#D4AF37]/20 text-[#D4AF37]'
                      : 'text-gray-200 hover:bg-white/10 hover:text-[#D4AF37]'
                      }`}
                    whileHover={{ scale: 1.1, boxShadow: '0 0 10px rgba(212, 175, 55, 0.3)' }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Icon className="h-4 w-4" />
                  </motion.div>
                </Link>
              );
            })}

            <Button
              variant="ghost"
              size="icon"
              onClick={handleSignOut}
              className="ml-1 text-red-400 hover:text-red-300 hover:bg-red-500/10 h-8 w-8"
              title="Sair"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>

          {/* Mobile Menu Button */}
          <motion.button
            className="lg:hidden text-gray-200 hover:text-[#D4AF37] p-2"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            whileTap={{ scale: 0.95 }}
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </motion.button>
        </div>

        {/* Mobile Navigation */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.2 }}
              className="lg:hidden fixed inset-x-0 top-[3.5rem] bg-white/95 backdrop-blur-xl border-t border-navy/10 z-50 overflow-hidden flex flex-col max-h-[calc(100vh-3.5rem)] shadow-2xl"
            >
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
                {allItems.map((item, index) => {
                  const Icon = item.icon;
                  const isActive = location.pathname === item.path;

                  return (
                    <motion.div
                      key={item.path}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.03 }}
                    >
                      <Link
                        to={item.path}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center justify-between p-4 rounded-xl text-sm font-bold transition-all ${isActive
                          ? 'bg-navy text-white shadow-lg'
                          : 'text-navy-dark hover:bg-navy/5'
                          }`}
                      >
                        <div className="flex items-center gap-3">
                          <Icon className="h-5 w-5 shrink-0" />
                          <span>{item.label}</span>
                        </div>
                        <ChevronRight className={`h-4 w-4 opacity-50 ${isActive ? 'text-white' : ''}`} />
                      </Link>
                    </motion.div>
                  );
                })}

                {/* Sair button inside the scrollable area */}
                <motion.button
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.2 }}
                  onClick={handleSignOut}
                  className="flex items-center justify-center gap-2 w-full p-4 mt-6 rounded-xl text-sm font-bold text-white bg-red-600/90 hover:bg-red-700 transition-colors shadow-lg"
                >
                  <LogOut className="h-5 w-5" />
                  <span>Sair do Sistema</span>
                </motion.button>
              </div>

              <div className="p-4 bg-navy/5 border-t border-navy/5 text-[10px] text-center text-navy/40 uppercase tracking-widest font-bold">
                CEPMGO - Gestão Escolar v2.0
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </nav >
  );
}