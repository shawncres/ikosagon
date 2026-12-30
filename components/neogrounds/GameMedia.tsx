import { HoverVideo } from "@/components/neogrounds/HoverVideo";
import { GameShot } from "@/components/neogrounds/GameShot";
import { cardImageSrc, cardVideoSrc, type Game } from "@/lib/neogrounds/games";

export function GameMedia({ game }: { game: Game }) {
  const image = cardImageSrc(game);
  if (image) return <GameShot src={image} title={game.title} />;
  const video = cardVideoSrc(game);
  if (video) return <HoverVideo src={video} title={game.title} />;
  return <GameShot title={game.title} />;
}
