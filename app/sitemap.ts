import type { MetadataRoute } from "next";
import { getLiveGames } from "@/lib/neogrounds/games";
import { getProjects } from "@/lib/projects";
import { SITE_URL } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const projects = await getProjects();
  const staticRoutes = ["", "/work-with-us", "/projects", "/about", "/contact"].map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: new Date(),
  }));

  const projectRoutes = projects.map((project) => ({
    url: `${SITE_URL}/projects/${project.slug}`,
    lastModified: new Date(),
  }));

  // IkoLearn's public pages (www.ikolearn.com forwards to /ikolearn).
  const ikolearnRoutes = ["/ikolearn", "/ikolearn/reader", "/ikolearn/privacy"].map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: new Date(),
  }));

  const neogroundsGames = getLiveGames();
  const neogroundsRoutes = [
    { url: `${SITE_URL}/neogrounds`, lastModified: new Date() },
    ...neogroundsGames.map((game) => ({
      url: `${SITE_URL}/neogrounds/${game.slug}`,
      lastModified: new Date(game.addedAt),
    })),
  ];

  return [...staticRoutes, ...projectRoutes, ...ikolearnRoutes, ...neogroundsRoutes];
}
