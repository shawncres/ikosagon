type Props = {
  src?: string;
  title: string;
};

export function GameShot({ src, title }: Props) {
  if (!src) {
    return (
      <div className="ng-placeholder" role="img" aria-label={`${title} screenshot placeholder`}>
        No screenshot
      </div>
    );
  }

  return (
    // Remote or local catalog URLs; a plain img avoids next.config image host changes.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="ng-shot"
      src={src}
      alt={`${title} screenshot`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
    />
  );
}
