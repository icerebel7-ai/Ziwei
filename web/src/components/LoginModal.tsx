import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { createClient } from '@supabase/supabase-js';
import { projectId, publicAnonKey } from '../utils/supabase/info';
import { Language } from '../App';
import { AlertCircle } from 'lucide-react';

const supabase = createClient(
  `https://${projectId}.supabase.co`,
  publicAnonKey
);

interface LoginModalProps {
  language: Language;
  onClose: () => void;
  onLogin: (accessToken: string) => void;
  onSwitchToRegister: () => void;
}

export function LoginModal({
  language,
  onClose,
  onLogin,
  onSwitchToRegister,
}: LoginModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  const translations = {
    en: {
      title: 'Login',
      email: 'Email',
      password: 'Password',
      rememberMe: 'Remember me',
      loginButton: 'Login',
      noAccount: "Don't have an account?",
      register: 'Register',
      orContinueWith: 'Or continue with',
      google: 'Google',
      facebook: 'Facebook',
      apple: 'Apple',
      forgotPassword: 'Forgot password?',
      googleSetupRequired: 'Please complete Google OAuth setup at Supabase dashboard',
      facebookSetupRequired: 'Please complete Facebook OAuth setup at Supabase dashboard',
      appleSetupRequired: 'Please complete Apple OAuth setup at Supabase dashboard',
    },
    zh: {
      title: '登录',
      email: '邮箱',
      password: '密码',
      rememberMe: '记住我',
      loginButton: '登录',
      noAccount: '还没有账号？',
      register: '注册',
      orContinueWith: '或使用以下方式继续',
      google: 'Google',
      facebook: 'Facebook',
      apple: 'Apple',
      forgotPassword: '忘记密码？',
      googleSetupRequired: '请在Supabase控制台完成Google OAuth设置',
      facebookSetupRequired: '请在Supabase控制台完成Facebook OAuth设置',
      appleSetupRequired: '请在Supabase控制台完成Apple OAuth设置',
    },
  };

  const t = translations[language];

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        setError(signInError.message);
        setLoading(false);
        return;
      }

      if (data.session?.access_token) {
        onLogin(data.session.access_token);
      }
    } catch (err: any) {
      console.error('Login error:', err);
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSocialLogin = async (provider: 'google' | 'facebook' | 'apple') => {
    setLoading(true);
    setError('');

    try {
      const { data, error: signInError } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: window.location.origin,
        },
      });

      if (signInError) {
        // Show setup instructions
        if (provider === 'google') {
          setError(t.googleSetupRequired);
        } else if (provider === 'facebook') {
          setError(t.facebookSetupRequired);
        } else if (provider === 'apple') {
          setError(t.appleSetupRequired);
        }
        setLoading(false);
        return;
      }

      // OAuth will redirect, so we don't need to do anything here
    } catch (err: any) {
      console.error('Social login error:', err);
      setError(err.message || 'Social login failed');
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md bg-gradient-to-br from-purple-50 to-indigo-50">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleEmailLogin} className="space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded flex items-start gap-2">
              <AlertCircle className="size-4 mt-0.5 flex-shrink-0" />
              <span className="text-sm">{error}</span>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="email">{t.email}</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">{t.password}</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded"
              />
              <span className="text-sm">{t.rememberMe}</span>
            </label>
            <button type="button" className="text-sm text-purple-600 hover:underline">
              {t.forgotPassword}
            </button>
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? '...' : t.loginButton}
          </Button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-300" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-2 bg-gradient-to-br from-purple-50 to-indigo-50">
                {t.orContinueWith}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleSocialLogin('google')}
              disabled={loading}
            >
              {t.google}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleSocialLogin('facebook')}
              disabled={loading}
            >
              {t.facebook}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleSocialLogin('apple')}
              disabled={loading}
            >
              {t.apple}
            </Button>
          </div>

          <div className="text-center text-sm">
            {t.noAccount}{' '}
            <button
              type="button"
              onClick={onSwitchToRegister}
              className="text-purple-600 hover:underline"
            >
              {t.register}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
