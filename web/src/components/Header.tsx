import React from 'react';
import { Sparkles, User, LogOut, Globe } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { getTranslation } from '../lib/i18n';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';

interface HeaderProps {
  currentPage: 'home' | 'divination' | 'profile' | 'recharge';
  onNavigate: (page: 'home' | 'divination' | 'profile' | 'recharge' | 'login' | 'register') => void;
}

export function Header({ currentPage, onNavigate }: HeaderProps) {
  const { language, setLanguage, user, setUser, setAccessToken } = useApp();

  const handleLogout = () => {
    setUser(null);
    setAccessToken(null);
    localStorage.removeItem('accessToken');
    onNavigate('home');
  };

  const toggleLanguage = () => {
    setLanguage(language === 'zh' ? 'en' : 'zh');
  };

  return (
    <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-50">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <div 
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => onNavigate('home')}
          >
            <Sparkles className="w-8 h-8 text-primary" />
            <div>
              <h1 className="text-xl font-bold">{getTranslation('appTitle', language)}</h1>
              <p className="text-xs text-muted-foreground">{getTranslation('appSubtitle', language)}</p>
            </div>
          </div>

          {/* Navigation */}
          <nav className="hidden md:flex items-center gap-6">
            <button
              onClick={() => onNavigate('home')}
              className={`hover:text-primary transition-colors ${
                currentPage === 'home' ? 'text-primary' : ''
              }`}
            >
              {getTranslation('home', language)}
            </button>
            <button
              onClick={() => onNavigate('divination')}
              className={`hover:text-primary transition-colors ${
                currentPage === 'divination' ? 'text-primary' : ''
              }`}
            >
              {getTranslation('divination', language)}
            </button>
          </nav>

          {/* User Menu */}
          <div className="flex items-center gap-4">
            {/* Language Toggle */}
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleLanguage}
              className="gap-2"
            >
              <Globe className="w-4 h-4" />
              {language === 'zh' ? '中文' : 'EN'}
            </Button>

            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="gap-2">
                    <User className="w-4 h-4" />
                    <span className="hidden sm:inline">{user.email}</span>
                    <span className="ml-2 text-primary">{user.credits} {getTranslation('credits', language)}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={() => onNavigate('profile')}>
                    <User className="w-4 h-4 mr-2" />
                    {getTranslation('profile', language)}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onNavigate('recharge')}>
                    <Sparkles className="w-4 h-4 mr-2" />
                    {getTranslation('recharge', language)}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout}>
                    <LogOut className="w-4 h-4 mr-2" />
                    {getTranslation('logout', language)}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  onClick={() => onNavigate('login')}
                >
                  {getTranslation('login', language)}
                </Button>
                <Button
                  onClick={() => onNavigate('register')}
                >
                  {getTranslation('register', language)}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
