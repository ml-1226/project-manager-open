// Settings → Look → layout. "studio" is the workbench structure with its own skin (src/studio.css).
export const LAYOUTS = ["classic", "calm", "bench", "studio"];
export const normLayout = l => (LAYOUTS.includes(l) ? l : "classic");
export const isBenchLike = l => l === "bench" || l === "studio";
