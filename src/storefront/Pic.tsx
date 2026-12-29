import { fallbackToOriginal, imageSrcSet, resizedImage } from '../lib/images';

/** A photo at about the size it is shown (width = CSS pixels), decoded off the main thread. Loaded when somebody gets near it, unless it is the first thing on the page. */
export function Pic({ src, width, alt = '', className, now = false }: { src: string; width: number; alt?: string; className?: string; now?: boolean }) {
  return <img src={resizedImage(src, width)} srcSet={imageSrcSet(src, width)} onError={fallbackToOriginal(src)} alt={alt} className={className} loading={now ? undefined : 'lazy'} decoding="async" />;
}
