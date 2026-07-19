import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Image, Sparkles, Clock, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/store/authStore';
import { generationApi } from '@/api/generations';

export default function DashboardPage() {
  const { user } = useAuthStore();
  const { data, isLoading } = useQuery({
    queryKey: ['generations', 1],
    queryFn: () => generationApi.getAll({ limit: 6 }),
  });

  const generations = data?.data?.generations ?? [];
  const total = data?.data?.pagination.total ?? 0;

  const stats = [
    { label: 'Total Posters', value: total, icon: Image, color: 'text-violet-500' },
    { label: 'This Month', value: generations.filter(g => new Date(g.createdAt).getMonth() === new Date().getMonth()).length, icon: TrendingUp, color: 'text-blue-500' },
    { label: 'In Progress', value: generations.filter(g => g.status === 'PROCESSING' || g.status === 'PENDING').length, icon: Clock, color: 'text-amber-500' },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">
            Welcome back, <span className="gradient-brand-text">{user?.name?.split(' ')[0]}</span> 👋
          </h1>
          <p className="mt-1 text-muted-foreground">
            {user?.businessProfile?.businessName ?? 'Set up your business profile to get started'}
          </p>
        </div>
        <Link to="/templates">
          <Button size="lg" className="gap-2 shadow-lg shadow-primary/20">
            <Sparkles className="h-4 w-4" /> Create New Poster
          </Button>
        </Link>
      </div>

      {/* Stats */}
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label} className="border-border/50">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{s.label}</CardTitle>
              <s.icon className={`h-4 w-4 ${s.color}`} />
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Recent generations */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-semibold">Recent Posters</h2>
          <Link to="/generations">
            <Button variant="ghost" size="sm">View all →</Button>
          </Link>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : generations.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-20 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl gradient-brand">
              <Image className="h-8 w-8 text-white" />
            </div>
            <h3 className="text-lg font-semibold">No posters yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Create your first AI-generated poster</p>
            <Link to="/templates" className="mt-4">
              <Button className="gap-2"><Sparkles className="h-4 w-4" /> Browse Templates</Button>
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {generations.map((g) => (
              <Link key={g.id} to={`/generations/${g.id}`}>
                <Card className="group overflow-hidden transition-all hover:shadow-lg hover:-translate-y-0.5 cursor-pointer">
                  <div className="aspect-video bg-gradient-to-br from-primary/20 to-blue-500/20 flex items-center justify-center">
                    {g.resultImageUrl ? (
                      <img src={g.resultImageUrl} alt="Poster" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-muted-foreground">
                        <Image className="h-8 w-8" />
                        <span className="text-xs capitalize">{g.status.toLowerCase()}</span>
                      </div>
                    )}
                  </div>
                  <CardContent className="py-3 px-4">
                    <p className="font-medium truncate">{g.template?.name ?? 'Poster'}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{new Date(g.createdAt).toLocaleDateString()}</p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
