import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Search, Tag } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { templateApi } from '@/api/templates';
import { businessApi } from '@/api/business';
import type { BusinessCategory } from '@/types';

export default function TemplatesPage() {
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('');

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => businessApi.getCategories(),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['templates', selectedCat],
    queryFn: () => templateApi.getAll({ categoryId: selectedCat || undefined, limit: 50 }),
  });

  const categories: BusinessCategory[] = catData?.data ?? [];
  const templates = (data?.data?.templates ?? []).filter((t) =>
    search ? t.name.toLowerCase().includes(search.toLowerCase()) || t.description?.toLowerCase().includes(search.toLowerCase()) : true
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold">Poster Templates</h1>
        <p className="mt-1 text-muted-foreground">Choose a template and customise it with your brand details</p>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input id="template-search" placeholder="Search templates…" className="pl-9"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant={selectedCat === '' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setSelectedCat('')}
          >
            All
          </Button>
          {categories.map((cat) => (
            <Button
              key={cat.id}
              id={`filter-${cat.slug}`}
              variant={selectedCat === cat.id ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSelectedCat(selectedCat === cat.id ? '' : cat.id)}
              className="gap-1.5"
            >
              <span>{cat.iconUrl}</span> {cat.name}
            </Button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : templates.length === 0 ? (
        <div className="flex flex-col items-center py-20 text-center">
          <Tag className="h-12 w-12 text-muted-foreground mb-4" />
          <p className="text-muted-foreground">No templates found. Try a different filter.</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((tmpl) => (
            <Link key={tmpl.id} to={`/templates/${tmpl.id}`}>
              <Card className="group overflow-hidden transition-all hover:shadow-xl hover:-translate-y-1 cursor-pointer border-border/50">
                {/* Thumbnail */}
                <div className="aspect-video bg-gradient-to-br from-primary/20 via-purple-500/10 to-blue-500/20 flex items-center justify-center relative overflow-hidden">
                  {tmpl.thumbnailUrl ? (
                    <img src={tmpl.thumbnailUrl} alt={tmpl.name} className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  ) : (
                    <div className="text-center px-4">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{tmpl.category?.name}</p>
                      <p className="mt-1 text-sm font-semibold">{tmpl.name}</p>
                    </div>
                  )}
                  <div className="absolute inset-0 gradient-brand opacity-0 group-hover:opacity-10 transition-opacity" />
                </div>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold truncate">{tmpl.name}</p>
                      {tmpl.description && (
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{tmpl.description}</p>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {tmpl.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                        {tag}
                      </span>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
