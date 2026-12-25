import type { MetadataRoute } from "next";

// NOTE: no `icons` yet — public/ only holds boiler product photos, which
// are not suitable as app icons. Add 192px + 512px (and maskable) PNG
// icons to public/ and list them here to make the PWA fully installable.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Stoker Boilers",
    short_name: "Stoker",
    description:
      "Fuel, steam and ledger operations for Stoker Boilers — office console and foreman field app.",
    start_url: "/f/home",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#181B20",
    theme_color: "#181B20",
    lang: "en",
  };
}
