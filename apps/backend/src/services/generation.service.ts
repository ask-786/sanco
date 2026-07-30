import sharp from 'sharp';
import { prisma } from '../db/prisma';
import { getProviderForRenderMode, PermanentProviderError, ReferenceImage } from './ai';
import { storage } from './storage';

/** Fills `{{key}}` placeholders in a template prompt with the user's values. */
export function resolvePrompt(basePrompt: string, fieldValues: Record<string, string>): string {
  return basePrompt.replace(/\{\{(\w+)\}\}/g, (_, key) => fieldValues[key] || `[${key}]`);
}

/**
 * Appends the exact strings that must survive into the artwork. Models drift on
 * text they only see inside prose, so the literal values are restated as a
 * checklist — this is the single biggest lever on text accuracy.
 */
export function buildPrompt(
  basePrompt: string,
  styleGuide: string | null,
  fieldValues: Record<string, string>,
): string {
  const sections = [resolvePrompt(basePrompt, fieldValues)];

  if (styleGuide) sections.push(`STYLE: ${styleGuide}`);

  const literals = Object.entries(fieldValues)
    .filter(([key, value]) => value?.trim() && !isNonTextField(key, value))
    .map(([key, value]) => `- ${key}: "${value.trim()}"`);

  if (literals.length > 0) {
    sections.push(
      'TEXT TO RENDER VERBATIM (copy these strings character for character):\n' + literals.join('\n'),
    );
  }

  return sections.join('\n\n');
}

/** Colours and file paths are inputs to the design, not text to draw. */
function isNonTextField(key: string, value: string): boolean {
  return key === 'userImage' || /^#[0-9a-f]{3,8}$/i.test(value) || value.startsWith('/uploads/');
}

/** Loads an image from storage, normalising it to something providers accept. */
async function loadReference(
  url: string,
  role: ReferenceImage['role'],
): Promise<ReferenceImage | null> {
  try {
    const raw = await storage.readByUrl(url);
    // Cap the long edge: providers reject oversized inputs, and a 12MP phone
    // photo costs input tokens without improving the poster.
    const buffer = await sharp(raw)
      .rotate()
      .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    return { buffer, mimeType: 'image/png', role };
  } catch (err) {
    console.warn(`Skipping ${role} reference ${url}:`, err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Runs one generation to completion and persists the result.
 *
 * Safe to call from a queue worker or inline. Throws on failure so the queue
 * can retry; the generation row is marked FAILED only once retries are spent.
 */
export async function processGeneration(generationId: string): Promise<void> {
  const generation = await prisma.generation.findUnique({
    where: { id: generationId },
    include: { template: true, user: { include: { businessProfile: true } } },
  });

  if (!generation) throw new Error(`Generation ${generationId} not found`);
  if (generation.status === 'COMPLETED') return; // Already done — retry replay.

  await prisma.generation.update({
    where: { id: generationId },
    data: { status: 'PROCESSING', attempts: { increment: 1 } },
  });

  const { template } = generation;
  const provider = getProviderForRenderMode(template.renderMode);

  try {
    const fieldValues = (generation.fieldValues ?? {}) as Record<string, string>;
    const profile = generation.user.businessProfile;

    // Reference images only matter to the generative providers; a composite
    // render reads its assets straight from the layout spec's slots.
    const references: ReferenceImage[] =
      template.renderMode === 'GENERATIVE'
        ? (
            await Promise.all([
              template.referenceImageUrl ? loadReference(template.referenceImageUrl, 'template') : null,
              generation.uploadedImageUrl ? loadReference(generation.uploadedImageUrl, 'product') : null,
              profile?.logoUrl ? loadReference(profile.logoUrl, 'logo') : null,
            ])
          ).filter((r): r is ReferenceImage => r !== null)
        : [];

    const result = await provider.generate({
      prompt: generation.resolvedPrompt ?? buildPrompt(template.basePrompt, template.styleGuide, fieldValues),
      aspectRatio: template.aspectRatio,
      references,
      composite:
        template.renderMode === 'COMPOSITE'
          ? {
              layoutSpec: template.layoutSpec,
              values: fieldValues,
              productImageUrl: generation.uploadedImageUrl,
              logoUrl: profile?.logoUrl,
              brand: { primary: profile?.primaryColor, secondary: profile?.secondaryColor },
            }
          : undefined,
    });

    const extension = result.mimeType.includes('jpeg') ? 'jpg' : 'png';
    const stored = await storage.save(result.buffer, {
      prefix: 'posters',
      extension,
      contentType: result.mimeType,
    });

    await prisma.generation.update({
      where: { id: generationId },
      data: {
        status: 'COMPLETED',
        resultImageUrl: stored.url,
        aiProvider: provider.name,
        aiModel: result.model,
        costCents: result.costCents,
        errorMessage: null,
        completedAt: new Date(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    // Permanent failures will never succeed on retry, so close them out now.
    if (err instanceof PermanentProviderError) {
      await prisma.generation.update({
        where: { id: generationId },
        data: { status: 'FAILED', errorMessage: message, completedAt: new Date() },
      });
      return;
    }

    await prisma.generation.update({
      where: { id: generationId },
      data: { errorMessage: message },
    });
    throw err;
  }
}

/** Called by the queue once every retry is exhausted. */
export async function markGenerationFailed(generationId: string, message: string): Promise<void> {
  await prisma.generation.update({
    where: { id: generationId },
    data: { status: 'FAILED', errorMessage: message, completedAt: new Date() },
  });
}
