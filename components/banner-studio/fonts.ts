import { Bebas_Neue, Geist, Montserrat, Playfair_Display } from "next/font/google";
import type { FontFamilyMap } from "@/lib/bannerRender";

const geist = Geist({ subsets: ["latin", "latin-ext", "cyrillic"] });
const montserrat = Montserrat({ subsets: ["latin", "latin-ext", "cyrillic"] });
const bebas = Bebas_Neue({ weight: "400", subsets: ["latin", "latin-ext"] });
const playfair = Playfair_Display({ subsets: ["latin", "latin-ext", "cyrillic"] });

export const BANNER_FONT_FAMILY: FontFamilyMap = {
  geist: geist.style.fontFamily,
  montserrat: montserrat.style.fontFamily,
  bebas: bebas.style.fontFamily,
  playfair: playfair.style.fontFamily,
};
