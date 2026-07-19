import { useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Loader2, Upload, X, Sparkles, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { templateApi } from '@/api/templates';
import { generationApi } from '@/api/generations';
import { useAuthStore } from '@/store/authStore';
import { toast } from '@/hooks/useToast';
import type { ConfigurableField } from '@/types';

export default function TemplateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['template', id],
    queryFn: () => templateApi.getById(id!),
    enabled: !!id,
  });

  const template = data?.data;
  const fields: ConfigurableField[] = template?.configurableFields?.fields ?? [];

  // Pre-fill with business profile defaults + template defaults
  const getDefaults = () => {
    const vals: Record<string, string> = {};
    if (template?.defaultValues) Object.assign(vals, template.defaultValues);
    if (user?.businessProfile) {
      vals['businessName'] = vals['businessName'] ?? user.businessProfile.businessName;
      if (user.businessProfile.primaryColor) vals['primaryColor'] = vals['primaryColor'] ?? user.businessProfile.primaryColor;
    }
    return vals;
  };

  const [fieldValues, setFieldValues] = useState<Record<string, string>>(() => getDefaults());
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => {
      const formData = new FormData();
      formData.append('templateId', id!);
      formData.append('fieldValues', JSON.stringify(fieldValues));
      if (imageFile) formData.append('userImage', imageFile);
      return generationApi.create(formData);
    },
    onSuccess: (res) => {
      if (res.success && res.data) {
        toast({ title: 'Poster created!', description: 'Your poster is being generated.', variant: 'success' });
        navigate(`/generations/${res.data.id}`);
      }
    },
    onError: () => toast({ title: 'Generation failed', description: 'Please try again.', variant: 'destructive' }),
  });

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  if (isLoading) return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );

  if (!template) return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
      <p className="text-muted-foreground">Template not found.</p>
      <Button variant="outline" onClick={() => navigate('/templates')}>Back to Templates</Button>
    </div>
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <Button variant="ghost" size="sm" className="mb-6 gap-2" onClick={() => navigate(-1)}>
        <ArrowLeft className="h-4 w-4" /> Back
      </Button>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Template info */}
        <div className="space-y-4">
          <div className="aspect-video rounded-2xl bg-gradient-to-br from-primary/20 via-purple-500/10 to-blue-500/20 flex items-center justify-center overflow-hidden">
            {template.thumbnailUrl ? (
              <img src={template.thumbnailUrl} alt={template.name} className="h-full w-full object-cover" />
            ) : (
              <div className="text-center px-6">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">{template.category?.name}</p>
                <p className="mt-2 text-lg font-bold">{template.name}</p>
              </div>
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold">{template.name}</h1>
            {template.description && <p className="mt-1 text-muted-foreground">{template.description}</p>}
            <div className="mt-3 flex flex-wrap gap-1">
              {template.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{tag}</span>
              ))}
            </div>
          </div>
        </div>

        {/* Configurable form */}
        <Card className="border-border/50 shadow-lg">
          <CardHeader>
            <CardTitle>Customise your poster</CardTitle>
            <CardDescription>Fill in your details to generate a personalised poster</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 max-h-[65vh] overflow-y-auto pr-2">
            {fields.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <Label htmlFor={`field-${field.key}`}>
                  {field.label}
                  {field.required && <span className="ml-1 text-destructive">*</span>}
                </Label>

                {field.type === 'textarea' ? (
                  <Textarea
                    id={`field-${field.key}`}
                    placeholder={field.placeholder}
                    value={fieldValues[field.key] ?? ''}
                    onChange={(e) => setFieldValues((p) => ({ ...p, [field.key]: e.target.value }))}
                    rows={3}
                  />
                ) : field.type === 'color' ? (
                  <div className="flex items-center gap-3">
                    <input
                      id={`field-${field.key}`}
                      type="color"
                      value={fieldValues[field.key] ?? '#6366f1'}
                      onChange={(e) => setFieldValues((p) => ({ ...p, [field.key]: e.target.value }))}
                      className="h-9 w-16 cursor-pointer rounded-md border border-input"
                    />
                    <Input
                      value={fieldValues[field.key] ?? ''}
                      onChange={(e) => setFieldValues((p) => ({ ...p, [field.key]: e.target.value }))}
                      placeholder="#6366f1"
                      className="font-mono"
                    />
                  </div>
                ) : field.type === 'image' ? (
                  <div className="space-y-2">
                    <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageChange} />
                    {imagePreview ? (
                      <div className="relative w-full overflow-hidden rounded-lg">
                        <img src={imagePreview} alt="Preview" className="w-full object-cover max-h-40 rounded-lg" />
                        <button
                          className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white"
                          onClick={() => { setImageFile(null); setImagePreview(null); }}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        id={`field-${field.key}`}
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border p-6 text-center hover:border-primary hover:bg-primary/5 transition-colors"
                      >
                        <Upload className="h-6 w-6 text-muted-foreground" />
                        <span className="text-sm text-muted-foreground">{field.placeholder ?? 'Click to upload image'}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <Input
                    id={`field-${field.key}`}
                    type="text"
                    placeholder={field.placeholder}
                    value={fieldValues[field.key] ?? ''}
                    onChange={(e) => setFieldValues((p) => ({ ...p, [field.key]: e.target.value }))}
                  />
                )}
              </div>
            ))}

            <Button
              id="generate-poster"
              className="w-full gap-2 shadow-lg shadow-primary/20 mt-2"
              size="lg"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending
                ? <><Loader2 className="h-4 w-4 animate-spin" /> Generating…</>
                : <><Sparkles className="h-4 w-4" /> Generate Poster</>
              }
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
