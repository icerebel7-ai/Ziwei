import { useState, useEffect } from 'react';
import { AuthPage } from './components/AuthPage';
import { HomePage } from './components/HomePage';
import { DivinationPage } from './components/DivinationPage';
import { ProfilePage } from './components/ProfilePage';
import { RechargePage } from './components/RechargePage';
import { AdminPage } from './components/AdminPage';
import { CasesPage } from './components/CasesPage';
import { LanguageProvider, useLanguage } from './components/LanguageContext';
import { supabase } from './utils/supabase/client';
import { Toaster } from './components/ui/sonner';

type Page = 'home' | 'divination' | 'profile' | 'recharge' | 'admin' | 'cases';

function AppContent() {
  const [currentPage, setCurrentPage] = useState<Page>('home');
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const { t } = useLanguage();

  useEffect(() => {
    // Check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser({ 
          id: session.user.id, 
          email: session.user.email,
          accessToken: session.access_token 
        });
      }
      setLoading(false);
    }).catch((error) => {
      console.error('Session error:', error);
      setLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser({ 
          id: session.user.id, 
          email: session.user.email,
          accessToken: session.access_token 
        });
      } else {
        setUser(null);
        setCurrentPage('home');
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setCurrentPage('home');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-900 via-indigo-900 to-blue-900">
        <div className="text-white">{t('loading')}</div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onLogin={(userData) => setUser(userData)} />;
  }

  // Check if user is admin (you can customize this logic)
  const isAdmin = user?.email?.includes('admin') || false;

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-indigo-900 to-blue-900">
      {currentPage === 'home' && (
        <HomePage 
          user={user}
          onNavigate={setCurrentPage}
          onLogout={handleLogout}
        />
      )}
      {currentPage === 'divination' && (
        <DivinationPage 
          user={user}
          onBack={() => setCurrentPage('home')}
        />
      )}
      {currentPage === 'profile' && (
        <ProfilePage 
          user={user}
          onNavigate={setCurrentPage}
          onLogout={handleLogout}
          onBack={() => setCurrentPage('home')}
        />
      )}
      {currentPage === 'recharge' && (
        <RechargePage 
          user={user}
          onBack={() => setCurrentPage('profile')}
        />
      )}
      {currentPage === 'admin' && isAdmin && (
        <AdminPage 
          user={user}
          onLogout={handleLogout}
        />
      )}
      {currentPage === 'cases' && (
        <CasesPage 
          onBack={() => setCurrentPage('home')}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
      <Toaster />
    </LanguageProvider>
  );
}