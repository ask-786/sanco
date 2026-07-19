import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Download, Image, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { generationApi } from '@/api/generations';

const statusColors: Record<string, string> = {
  PENDING: 'bg-amber-500/10 text-amber-600',
  PROCESSING: 'bg-blue-500/10 text-blue-600',
  COMPLETED: 'bg-green-500/10 text-green-600',
  FAILED: 'bg-red-500/10 text-red-600',
};

export default function GenerationsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['generations'],
    queryFn: () => generationApi.getAll({ limit: 50 }),
    refetchInterval: 5000,
  });

  const generations = data?.data?.generations ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">My Posters</h1>
          <p className="mt-1 text-muted-foreground">All your AI-generated posters</p>
        </div>
        <Link to="/templates">
          <Button className="gap-2"><Sparkles className="h-4 w-4" /> New Poster</Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : generations.length === 0 ? (
        <div className="flex flex-col items-center py-20 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl gradient-brand">
            <Image className="h-8 w-8 text-white" />
          </div>
          <h3 className="text-lg font-semibold">No posters yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">Pick a template and create your first poster</p>
          <Link to="/templates" className="mt-4">
            <Button className="gap-2"><Sparkles className="h-4 w-4" /> Browse Templates</Button>
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {generations.map((g) => (
            <Link key={g.id} to={`/generations/${g.id}`}>
              <Card className="group overflow-hidden hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer border-border/50">
                <div className="aspect-video bg-gradient-to-br from-primary/20 to-blue-500/20 flex items-center justify-center">
                  {g.resultImageUrl ? (
                    <img src={g.resultImageUrl} alt="Poster" className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-muted-foreground">
                      <Image className="h-8 w-8" />
                      {(g.status === 'PENDING' || g.status === 'PROCESSING') && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                    </div>
                  )}
                </div>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold truncate">{g.template?.name ?? 'Poster'}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{new Date(g.createdAt).toLocaleDateString()}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[g.status]}`}>
                      {g.status}
                    </span>
                  </div>
                  {g.resultImageUrl && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3 w-full gap-2"
                      onClick={(e) => {
                        e.preventDefault();
                        window.open(g.resultImageUrl!, '_blank');
                      }}
                    >
                      <Download className="h-3 w-3" /> Download
                    </Button>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
