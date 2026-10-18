import { Anton, Bebas_Neue, Caveat, Geist, Montserrat, Oswald, Pacifico, Playfair_Display, Poppins } from "next/font/google";
import type { FontFamilyMap } from "@/lib/bannerRender";

const geist = Geist({ subsets: ["latin", "latin-ext", "cyrillic"] });
const montserrat = Montserrat({ subsets: ["latin", "latin-ext", "cyrillic"] });
const poppins = Poppins({ weight: ["400", "600", "800"], subsets: ["latin", "latin-ext"] });
const bebas = Bebas_Neue({ weight: "400", subsets: ["latin", "latin-ext"] });
const anton = Anton({ weight: "400", subsets: ["latin", "latin-ext"] });
const oswald = Oswald({ subsets: ["latin", "latin-ext", "cyrillic"] });
const playfair = Playfair_Display({ subsets: ["latin", "latin-ext", "cyrillic"] });
const pacifico = Pacifico({ weight: "400", subsets: ["latin", "latin-ext", "cyrillic"] });
const caveat = Caveat({ subsets: ["latin", "latin-ext", "cyrillic"] });

export const BANNER_FONT_FAMILY: FontFamilyMap = {
  geist: geist.style.fontFamily,
  montserrat: montserrat.style.fontFamily,
  poppins: poppins.style.fontFamily,
  bebas: bebas.style.fontFamily,
  anton: anton.style.fontFamily,
  oswald: oswald.style.fontFamily,
  playfair: playfair.style.fontFamily,
  pacifico: pacifico.style.fontFamily,
  caveat: caveat.style.fontFamily,
};
