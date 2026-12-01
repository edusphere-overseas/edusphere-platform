import NextImage from "next/image";
import type { SanityPhoto } from "@/lib/content";

type Props = {
  photo: SanityPhoto;
  className?: string;
  sizes: string;
  fill?: boolean;
  width?: number;
  height?: number;
  priority?: boolean;
};

/**
 * A photo from the content panel (served by this website under /media) or, until it has been
 * copied over, from the old content area's image CDN.
 */
export function SanityImage({ photo, className, sizes, fill, width, height, priority }: Props) {
  const url = photo.asset?.url;
  if (!url) return null;
  if (url.startsWith("/")) {
    const dims = photo.asset?.metadata?.dimensions;
    return (
      <NextImage
        src={url}
        alt={photo.alt || ""}
        sizes={sizes}
        className={className}
        fill={fill}
        width={fill ? undefined : (width ?? dims?.width ?? 1200)}
        height={fill ? undefined : (height ?? dims?.height ?? 800)}
        preload={priority}
      />
    );
  }
  // The old content area's image CDN resizes on the fly
  const blur = photo.asset?.metadata?.lqip;
  const dims = photo.asset?.metadata?.dimensions;
  return (
    <NextImage
      src={url}
      loader={sanityLoader}
      alt={photo.alt || ""}
      sizes={sizes}
      className={className}
      fill={fill}
      width={fill ? undefined : (width ?? dims?.width ?? 1200)}
      height={fill ? undefined : (height ?? dims?.height ?? 800)}
      preload={priority}
      placeholder={blur ? (blur as `data:image/${string}`) : undefined}
    />
  );
}

function sanityLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  return `${src}?w=${width}&q=${quality ?? 75}&fit=max&auto=format`;
}
