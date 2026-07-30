import { env } from '../../config/env';
import { CompositeProvider } from '../render/composite.provider';
import { GeminiImageProvider } from './gemini.provider';
import { MockImageProvider } from './mock.provider';
import { OpenAIImageProvider } from './openai.provider';
import { ImageProvider } from './types';

const cache = new Map<string, ImageProvider>();

function memo(key: string, build: () => ImageProvider): ImageProvider {
  let provider = cache.get(key);
  if (!provider) {
    provider = build();
    cache.set(key, provider);
  }
  return provider;
}

/**
 * Resolves the provider configured by `IMAGE_PROVIDER`, for templates that
 * generate their artwork from a prompt.
 *
 * Falls back to the mock renderer when the selected provider has no API key,
 * so a missing secret degrades to a visible placeholder rather than a 500 on
 * every generation.
 */
export function getGenerativeProvider(): ImageProvider {
  switch (env.IMAGE_PROVIDER) {
    case 'gemini':
      if (!env.GEMINI_API_KEY) {
        console.warn('⚠️  IMAGE_PROVIDER=gemini but GEMINI_API_KEY is unset — using mock renderer.');
        return memo('mock', () => new MockImageProvider());
      }
      return memo('gemini', () => new GeminiImageProvider(env.GEMINI_API_KEY!));

    case 'openai':
      if (!env.OPENAI_API_KEY) {
        console.warn('⚠️  IMAGE_PROVIDER=openai but OPENAI_API_KEY is unset — using mock renderer.');
        return memo('mock', () => new MockImageProvider());
      }
      return memo('openai', () => new OpenAIImageProvider(env.OPENAI_API_KEY!));

    default:
      return memo('mock', () => new MockImageProvider());
  }
}

export function getCompositeProvider(): ImageProvider {
  return memo('composite', () => new CompositeProvider());
}

/**
 * Picks the provider for a template. Rendering mode is a property of the
 * template, not of the deployment: a designed plate is composited, while a
 * prompt-only template goes to the configured image model.
 */
export function getProviderForRenderMode(renderMode: string): ImageProvider {
  return renderMode === 'GENERATIVE' ? getGenerativeProvider() : getCompositeProvider();
}

export * from './types';
