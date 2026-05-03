import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Language, User } from '../App';
import { projectId } from '../utils/supabase/info';
import { Check, CreditCard } from 'lucide-react';

interface RechargeModalProps {
  language: Language;
  user: User | null;
  accessToken: string | null;
  onClose: () => void;
  onSuccess: () => void;
}

interface Package {
  id: string;
  credits: number;
  price: number;
  popular?: boolean;
}

export function RechargeModal({
  language,
  user,
  accessToken,
  onClose,
  onSuccess,
}: RechargeModalProps) {
  const [selectedPackage, setSelectedPackage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const packages: Package[] = [
    { id: 'basic', credits: 100, price: 9.99 },
    { id: 'standard', credits: 300, price: 24.99, popular: true },
    { id: 'premium', credits: 600, price: 44.99 },
    { id: 'ultimate', credits: 1200, price: 79.99 },
  ];

  const translations = {
    en: {
      title: 'Recharge Credits',
      selectPackage: 'Select a package',
      credits: 'Credits',
      popular: 'Popular',
      purchase: 'Purchase',
      processing: 'Processing...',
      paymentNote: 'Note: This is a demo. No real payment will be processed.',
    },
    zh: {
      title: '积分充值',
      selectPackage: '选择套餐',
      credits: '积分',
      popular: '热门',
      purchase: '购买',
      processing: '处理中...',
      paymentNote: '注意：这是演示版本，不会进行真实支付。',
    },
  };

  const t = translations[language];

  const handlePurchase = async () => {
    if (!selectedPackage || !accessToken) return;

    setLoading(true);

    const pkg = packages.find((p) => p.id === selectedPackage);
    if (!pkg) return;

    try {
      // In production, integrate with Stripe, PayPal, etc.
      // For demo purposes, we'll directly add credits
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/user/credits/add`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ credits: pkg.credits }),
        }
      );

      if (response.ok) {
        onSuccess();
        onClose();
      }
    } catch (error) {
      console.error('Recharge error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-3xl bg-gradient-to-br from-purple-50 to-indigo-50">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          <div className="text-sm text-center bg-yellow-50 border border-yellow-200 text-yellow-800 px-4 py-2 rounded">
            {t.paymentNote}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {packages.map((pkg) => (
              <Card
                key={pkg.id}
                className={`relative p-6 cursor-pointer transition-all ${
                  selectedPackage === pkg.id
                    ? 'ring-2 ring-purple-500 bg-purple-50'
                    : 'hover:shadow-lg'
                }`}
                onClick={() => setSelectedPackage(pkg.id)}
              >
                {pkg.popular && (
                  <div className="absolute top-0 right-0 bg-gradient-to-r from-purple-500 to-pink-500 text-white px-3 py-1 rounded-bl-lg rounded-tr-lg text-sm">
                    {t.popular}
                  </div>
                )}

                <div className="flex items-center justify-between mb-4">
                  <div>
                    <div className="text-3xl">{pkg.credits}</div>
                    <div className="text-sm opacity-60">{t.credits}</div>
                  </div>
                  {selectedPackage === pkg.id && (
                    <div className="w-6 h-6 bg-purple-500 rounded-full flex items-center justify-center">
                      <Check className="size-4 text-white" />
                    </div>
                  )}
                </div>

                <div className="text-2xl text-purple-600">
                  ${pkg.price}
                </div>
              </Card>
            ))}
          </div>

          <Button
            onClick={handlePurchase}
            disabled={!selectedPackage || loading}
            className="w-full"
            size="lg"
          >
            <CreditCard className="size-4 mr-2" />
            {loading ? t.processing : t.purchase}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
