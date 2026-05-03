import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { Info, UserPlus, LogIn } from 'lucide-react';

interface AuthHelpAlertProps {
  isLogin: boolean;
}

export function AuthHelpAlert({ isLogin }: AuthHelpAlertProps) {
  if (isLogin) {
    return (
      <Alert className="border-blue-500/20 bg-blue-50 mt-4">
        <LogIn className="h-4 w-4 text-blue-600" />
        <AlertTitle className="text-blue-900">Returning User</AlertTitle>
        <AlertDescription className="text-blue-700 text-sm">
          Enter your registered email and password to sign in.
          <br />
          <span className="text-xs text-blue-600">
            First time here? Click "Don't have an account? Sign up" below.
          </span>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert className="border-green-500/20 bg-green-50 mt-4">
      <UserPlus className="h-4 w-4 text-green-600" />
      <AlertTitle className="text-green-900">New User</AlertTitle>
      <AlertDescription className="text-green-700 text-sm">
        Create your account and get <strong>100 free points</strong> to start divination!
        <br />
        <span className="text-xs text-green-600">
          Already registered? Click "Already have an account? Sign in" below.
        </span>
      </AlertDescription>
    </Alert>
  );
}
