import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kisan Saathi",
    short_name: "Kisan Saathi",
    description: "AI assistant for farmers",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F5EE",
    theme_color: "#0E4D3A",
  };
}
