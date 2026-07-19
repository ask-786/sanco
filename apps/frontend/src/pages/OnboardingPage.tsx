import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Loader2, Building2, ChevronRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { businessApi } from '@/api/business';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/hooks/useToast';
import type { BusinessCategory } from '@/types';

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { updateUser, user } = useAuthStore();
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedCategory, setSelectedCategory] = useState<BusinessCategory | null>(null);
  const [businessName, setBusinessName] = useState('');

  const { data: categoriesData, isLoading } = useQuery({
    queryKey: ['categories'],
    queryFn: () => businessApi.getCategories(),
  });

  const mutation = useMutation({
    mutationFn: () =>
      businessApi.upsertProfile({ businessName, categoryId: selectedCategory!.id }),
    onSuccess: (res) => {
      if (res.success && user) {
        updateUser({ ...user, businessProfile: res.data });
        toast({ title: 'Profile saved!', variant: 'success' });
        navigate('/templates');
      }
    },
    onError: () => toast({ title: 'Error saving profile', variant: 'destructive' }),
  });

  const categories: BusinessCategory[] = categoriesData?.data ?? [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <div className="mx-auto max-w-2xl py-16">
        <div className="mb-10 flex items-center justify-center gap-3">
          {[1, 2].map((s) => (
            <div key={s} className="flex items-center gap-3">
              <div className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold transition-all ${
                s < step ? 'gradient-brand text-white' : s === step ? 'gradient-brand text-white shadow-lg' : 'bg-muted text-muted-foreground'
              }`}>
                {s < step ? <Check className="h-4 w-4" /> : s}
              </div>
              {s < 2 && <div className={`h-px w-16 ${s < step ? 'bg-primary' : 'bg-border'}`} />}
            </div>
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-6">
            <div className="text-center">
              <h2 className="text-3xl font-bold">What's your business?</h2>
              <p className="mt-2 text-muted-foreground">Choose your category to get relevant poster templates</p>
            </div>
            {isLoading ? (
              <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    id={`category-${cat.slug}`}
                    onClick={() => setSelectedCategory(cat)}
                    className={`relative flex flex-col items-center gap-3 rounded-xl border-2 p-4 text-center transition-all hover:border-primary hover:shadow-md ${
                      selectedCategory?.id === cat.id ? 'border-primary bg-primary/5 shadow-md' : 'border-border bg-card'
                    }`}
                  >
                    <span className="text-3xl">{cat.iconUrl}</span>
                    <span className="text-sm font-medium leading-tight">{cat.name}</span>
                    {selectedCategory?.id === cat.id && (
                      <div className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full gradient-brand">
                        <Check className="h-3 w-3 text-white" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <Button id="onboarding-next" size="lg" disabled={!selectedCategory} onClick={() => setStep(2)} className="gap-2">
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div className="text-center">
              <h2 className="text-3xl font-bold">Name your business</h2>
              <p className="mt-2 text-muted-foreground">This will personalise your posters</p>
            </div>
            <Card className="border-border/50 shadow-lg">
              <CardContent className="pt-6 space-y-4">
                <div className="flex items-center gap-3 rounded-lg bg-primary/5 p-3">
                  <span className="text-2xl">{selectedCategory?.iconUrl}</span>
                  <div>
                    <p className="text-xs text-muted-foreground">Selected category</p>
                    <p className="font-semibold">{selectedCategory?.name}</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="business-name">Business name</Label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input id="business-name" className="pl-9" placeholder="e.g. Bella Italia Restaurant"
                      value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
                  </div>
                </div>
                <div className="flex gap-3">
                  <Button variant="outline" className="flex-1" onClick={() => setStep(1)}>Back</Button>
                  <Button id="onboarding-save" className="flex-1"
                    disabled={!businessName.trim() || mutation.isPending} onClick={() => mutation.mutate()}>
                    {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save & Continue'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
