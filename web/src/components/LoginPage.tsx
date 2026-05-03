import React, { useState } from 'react';
import { Mail, Lock, Chrome, Apple as AppleIcon, Facebook } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { getTranslation } from '../lib/i18n';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Checkbox } from './ui/checkbox';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { toast } from 'sonner@2.0.3';
import { projectId, publicAnonKey } from '../utils/supabase/info';

interface LoginPageProps {
  onNavigate: (page: 'home' | 'register') => void;
}

export function LoginPage({ onNavigate }: LoginPageProps) {
  const { language, setUser, setAccessToken } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${publicAnonKey}`
        },
        body: JSON.stringify({ email, password, rememberMe })
      });

      const data = await response.json();

      if (response.ok) {
        setUser(data.user);
        setAccessToken(data.accessToken);
        toast.success(getTranslation('loginSuccess', language));
        onNavigate('home');
      } else {
        toast.error(data.error || getTranslation('error', language));
      }
    } catch (error) {
      console.error('Login error:', error);
      toast.error(getTranslation('error', language));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSocialLogin = async (provider: 'google' | 'apple' | 'facebook') => {
    toast.info(`${provider} login - Please complete OAuth setup in Supabase dashboard`);
    // Note: Social login requires OAuth configuration in Supabase
    // Users need to follow instructions at:
    // - Google: https://supabase.com/docs/guides/auth/social-login/auth-google
    // - Apple: https://supabase.com/docs/guides/auth/social-login/auth-apple
    // - Facebook: https://supabase.com/docs/guides/auth/social-login/auth-facebook
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-b from-background to-secondary/20">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <CardTitle className="text-2xl">{getTranslation('login', language)}</CardTitle>
          <CardDescription>{getTranslation('appSubtitle', language)}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Social Login Buttons */}
          <div className="space-y-2">
            <Button
              variant="outline"
              className="w-full gap-2"
              onClick={() => handleSocialLogin('google')}
            >
              <Chrome className="w-5 h-5" />
              {getTranslation('loginWithGoogle', language)}
            </Button>
            <Button
              variant="outline"
              className="w-full gap-2"
              onClick={() => handleSocialLogin('apple')}
            >
              <AppleIcon className="w-5 h-5" />
              {getTranslation('loginWithApple', language)}
            </Button>
            <Button
              variant="outline"
              className="w-full gap-2"
              onClick={() => handleSocialLogin('facebook')}
            >
              <Facebook className="w-5 h-5" />
              {getTranslation('loginWithFacebook', language)}
            </Button>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">Or</span>
            </div>
          </div>

          {/* Email Login Form */}
          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">{getTranslation('email', language)}</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="your@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">{getTranslation('password', language)}</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10"
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="remember"
                  checked={rememberMe}
                  onCheckedChange={(checked) => setRememberMe(checked as boolean)}
                />
                <Label htmlFor="remember" className="text-sm cursor-pointer">
                  {getTranslation('rememberMe', language)}
                </Label>
              </div>
              <button
                type="button"
                className="text-sm text-primary hover:underline"
              >
                {getTranslation('forgotPassword', language)}
              </button>
            </div>

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? getTranslation('loading', language) : getTranslation('loginWithEmail', language)}
            </Button>
          </form>

          <div className="text-center text-sm">
            <span className="text-muted-foreground">{getTranslation('noAccount', language)} </span>
            <button
              onClick={() => onNavigate('register')}
              className="text-primary hover:underline"
            >
              {getTranslation('registerNow', language)}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
