import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, Loader2, RefreshCw, Sparkles, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { generationApi } from '@/api/generations';
import { toast } from '@/hooks/useToast';
import type { Generation } from '@/types';

/** Statuses that will still change on their own, so the page keeps polling. */
const IN_FLIGHT = new Set(['PENDING', 'PROCESSING']);

export default function GenerationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['generation', id],
    queryFn: () => generationApi.getById(id!),
    enabled: !!id,
    // Generation runs on a worker, so the result arrives after the request
    // that created it. Poll while it is in flight, then stop.
    refetchInterval: (query) => {
      const status = query.state.data?.data?.status;
      return status && IN_FLIGHT.has(status) ? 2000 : false;
    },
  });

  const generation = data?.data as Generation | undefined;

  const retry = useMutation({
    mutationFn: () => generationApi.retry(id!),
    onSuccess: () => {
      toast({ title: 'Retrying', description: 'Your poster is being generated again.' });
      queryClient.invalidateQueries({ queryKey: ['generation', id] });
    },
    onError: () => toast({ title: 'Retry failed', description: 'Please try again.', variant: 'destructive' }),
  });

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!generation) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Poster not found.</p>
        <Button variant="outline" onClick={() => navigate('/generations')}>Back to My Posters</Button>
      </div>
    );
  }

  const pending = IN_FLIGHT.has(generation.status);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Button variant="ghost" size="sm" className="mb-6 gap-2" onClick={() => navigate('/generations')}>
        <ArrowLeft className="h-4 w-4" /> My Posters
      </Button>

      <div className="mb-6">
        <h1 className="text-2xl font-bold">{generation.template?.name ?? 'Your poster'}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Created {new Date(generation.createdAt).toLocaleString()}
          {generation.aiModel && ` · ${generation.aiModel}`}
        </p>
      </div>

      <Card className="overflow-hidden border-border/50 shadow-lg">
        <CardContent className="p-0">
          {pending && (
            <div className="flex min-h-[420px] flex-col items-center justify-center gap-4 bg-muted/30 px-6 text-center">
              <div className="relative">
                <Sparkles className="h-10 w-10 text-primary" />
                <Loader2 className="absolute -right-3 -top-3 h-5 w-5 animate-spin text-primary" />
              </div>
              <div>
                <p className="font-medium">
                  {generation.status === 'PENDING' ? 'Queued…' : 'Designing your poster…'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  This usually takes a few seconds. The page updates itself.
                </p>
              </div>
            </div>
          )}

          {generation.status === 'FAILED' && (
            <div className="flex min-h-[420px] flex-col items-center justify-center gap-4 bg-destructive/5 px-6 text-center">
              <TriangleAlert className="h-10 w-10 text-destructive" />
              <div>
                <p className="font-medium">Generation failed</p>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  {generation.errorMessage ?? 'Something went wrong while creating your poster.'}
                </p>
              </div>
              <Button onClick={() => retry.mutate()} disabled={retry.isPending} className="gap-2">
                {retry.isPending
                  ? <><Loader2 className="h-4 w-4 animate-spin" /> Retrying…</>
                  : <><RefreshCw className="h-4 w-4" /> Try again</>}
              </Button>
            </div>
          )}

          {generation.status === 'COMPLETED' && generation.resultImageUrl && (
            <img
              src={generation.resultImageUrl}
              alt={generation.template?.name ?? 'Generated poster'}
              className="w-full"
            />
          )}

          {/* A completed generation with no image means the provider reported
              success but stored nothing — surfaced rather than shown blank. */}
          {generation.status === 'COMPLETED' && !generation.resultImageUrl && (
            <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 bg-muted/30 px-6 text-center">
              <TriangleAlert className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                This poster completed without an image. Try generating it again.
              </p>
              <Button variant="outline" onClick={() => retry.mutate()}>Try again</Button>
            </div>
          )}
        </CardContent>
      </Card>

      {generation.status === 'COMPLETED' && generation.resultImageUrl && (
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild className="gap-2">
            <a href={generation.resultImageUrl} download={`poster-${generation.id}.png`}>
              <Download className="h-4 w-4" /> Download
            </a>
          </Button>
          {generation.templateId && (
            <Button variant="outline" asChild>
              <Link to={`/templates/${generation.templateId}`}>Make another</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
