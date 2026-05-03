import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Sparkles, UserPlus, LogIn } from 'lucide-react';

export function QuickStartGuide() {
  return (
    <Card className="border-purple-500/20 bg-white/90 backdrop-blur mt-4">
      <CardHeader>
        <CardTitle className="text-center flex items-center justify-center gap-2">
          <Sparkles className="w-5 h-5 text-purple-600" />
          Quick Start Guide
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex items-start gap-3">
          <UserPlus className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-green-700">First time here?</p>
            <p className="text-gray-600">Click "Sign Up" and create a new account. You'll get 100 free points!</p>
          </div>
        </div>
        
        <div className="flex items-start gap-3">
          <LogIn className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-blue-700">Returning user?</p>
            <p className="text-gray-600">Click "Already have an account? Sign in" to login with your credentials.</p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <div className="text-purple-600 flex-shrink-0 mt-0.5">⚙️</div>
          <div>
            <p className="font-medium text-purple-700">Admin Access</p>
            <p className="text-gray-600">Use an email containing "admin" (e.g., admin@test.com) to access the admin dashboard.</p>
          </div>
        </div>

        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mt-3">
          <p className="text-yellow-800 text-xs">
            <strong>Note:</strong> Social login (Google/Facebook/Apple) requires OAuth configuration in Supabase dashboard. 
            For now, please use email registration.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
