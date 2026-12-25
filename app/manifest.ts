import type { MetadataRoute } from "next";

/** Added to a home screen, the game opens with no browser bars, sideways. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "The Cow",
    short_name: "The Cow",
    description: "A 3D comedy game where you are the cow.",
    start_url: "/",
    display: "fullscreen",
    orientation: "landscape",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
