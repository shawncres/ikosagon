import type { GameBuzz } from "@/lib/neogrounds/games";

export function BuzzQuotes({ buzz }: { buzz?: GameBuzz[] }) {
  const quotes = (buzz ?? []).slice(0, 2);
  if (quotes.length === 0) return null;
  return (
    <ul className="ng-buzz">
      {quotes.map((item) => (
        <li key={`${item.url}-${item.quote}`}>
          <blockquote>
            <p>{item.quote}</p>
            <footer>
              <a href={item.url} target="_blank" rel="noopener noreferrer">
                {item.author}
              </a>
              {" · "}
              <a href={item.url} target="_blank" rel="noopener noreferrer">
                Permalink
              </a>
            </footer>
          </blockquote>
        </li>
      ))}
    </ul>
  );
}
