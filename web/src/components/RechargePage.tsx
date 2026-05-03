import { useState } from 'react';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { useLanguage } from './LanguageContext';
import { ArrowLeft, CreditCard, Check, Sparkles } from 'lucide-react';
import { projectId } from '../utils/supabase/info';
import { toast } from 'sonner@2.0.3';

interface RechargePageProps {
  user: any;
  onBack: () => void;
}

const PACKAGES = [
  { id: 'basic', points: 100, price: 9.99, popular: false },
  { id: 'standard', points: 300, price: 24.99, popular: true },
  { id: 'premium', points: 600, points_bonus: 50, price: 49.99, popular: false },
  { id: 'ultimate', points: 1200, points_bonus: 200, price: 89.99, popular: false },
];

export function RechargePage({ user, onBack }: RechargePageProps) {
  const { t, language } = useLanguage();
  const [selectedPackage, setSelectedPackage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handlePurchase = async () => {
    if (!selectedPackage) {
      toast.error(t('error'), { description: 'Please select a package' });
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/payment/charge`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.accessToken}`,
          },
          body: JSON.stringify({ packageId: selectedPackage }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Payment failed');
      }

      toast.success(t('paymentSuccess'), { 
        description: `+${data.pointsAdded} ${t('points')}`,
        duration: 5000,
      });
      
      // Wait a moment then go back
      setTimeout(() => {
        onBack();
      }, 1500);
    } catch (error: any) {
      console.error('Payment error:', error);
      toast.error(t('paymentFailed'), { description: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="border-b border-white/10 bg-black/20 backdrop-blur">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              onClick={onBack}
              className="text-white hover:bg-white/10"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t('back')}
            </Button>

            <h1 className="text-white">{t('accountRecharge')}</h1>

            <div className="w-20" /> {/* Spacer */}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-white mb-2">{t('selectPackage')}</h2>
            <p className="text-purple-200">
              {language === 'zh' 
                ? '选择适合您的积分套餐，开启占卜之旅'
                : 'Choose the right points package for your divination journey'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {PACKAGES.map((pkg) => {
              const totalPoints = pkg.points + (pkg.points_bonus || 0);
              const isSelected = selectedPackage === pkg.id;
              
              return (
                <Card
                  key={pkg.id}
                  className={`relative cursor-pointer transition-all ${
                    isSelected
                      ? 'border-yellow-400 border-2 bg-gradient-to-br from-yellow-50 to-orange-50 scale-105'
                      : 'border-purple-500/20 bg-white/95 hover:bg-white hover:scale-105'
                  } ${pkg.popular ? 'ring-2 ring-purple-500' : ''}`}
                  onClick={() => setSelectedPackage(pkg.id)}
                >
                  {pkg.popular && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white px-4 py-1 rounded-full">
                        {language === 'zh' ? '最受欢迎' : 'Most Popular'}
                      </span>
                    </div>
                  )}

                  {isSelected && (
                    <div className="absolute -top-2 -right-2">
                      <div className="bg-yellow-400 rounded-full p-1">
                        <Check className="w-4 h-4 text-white" />
                      </div>
                    </div>
                  )}

                  <CardHeader>
                    <CardTitle className="text-center">
                      <div className="mb-2">
                        <Sparkles className="w-8 h-8 mx-auto text-purple-600" />
                      </div>
                      <div className={isSelected ? 'text-yellow-900' : ''}>
                        {totalPoints} {t('points')}
                      </div>
                    </CardTitle>
                    {pkg.points_bonus && (
                      <CardDescription className="text-center">
                        <span className="text-green-600">
                          +{pkg.points_bonus} {language === 'zh' ? '赠送' : 'Bonus'}
                        </span>
                      </CardDescription>
                    )}
                  </CardHeader>
                  <CardContent className="text-center">
                    <div className={`mb-4 ${isSelected ? 'text-yellow-900' : ''}`}>
                      ${pkg.price}
                    </div>
                    <div className="text-muted-foreground">
                      {language === 'zh' 
                        ? `约 ${Math.floor(pkg.points / 10)} 次占卜`
                        : `~${Math.floor(pkg.points / 10)} divinations`}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card className="border-purple-500/20 bg-white/95 backdrop-blur">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="mb-1">
                    {selectedPackage 
                      ? `${PACKAGES.find(p => p.id === selectedPackage)?.points} ${t('points')}` 
                      : t('selectPackage')}
                  </h4>
                  <p className="text-muted-foreground">
                    {selectedPackage 
                      ? `$${PACKAGES.find(p => p.id === selectedPackage)?.price}`
                      : language === 'zh' ? '请选择一个套餐' : 'Please select a package'}
                  </p>
                </div>
                <Button
                  onClick={handlePurchase}
                  disabled={!selectedPackage || loading}
                  size="lg"
                  className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700"
                >
                  <CreditCard className="w-5 h-5 mr-2" />
                  {loading ? t('loading') : t('pay')}
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="mt-8 text-center text-purple-200">
            <p className="mb-2">
              {language === 'zh' 
                ? '* 此为演示版本，实际支付功能需要集成支付网关（如 Stripe、PayPal 等）'
                : '* This is a demo version. Actual payment requires payment gateway integration (Stripe, PayPal, etc.)'}
            </p>
            <p className="text-purple-300">
              {language === 'zh' 
                ? '💳 支持信用卡、借记卡、PayPal 等多种支付方式'
                : '💳 Supports credit cards, debit cards, PayPal, and more'}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
