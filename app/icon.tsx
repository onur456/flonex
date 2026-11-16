import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

const pacifico = readFile(join(process.cwd(), "app/fonts/Pacifico-Regular.ttf"));

export default async function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0F291E",
          color: "#ffffff",
          fontFamily: "Pacifico",
          fontSize: 46,
          lineHeight: 1,
          paddingTop: 10,
        }}
      >
        F
      </div>
    ),
    {
      ...size,
      fonts: [
        {
          name: "Pacifico",
          data: await pacifico,
          style: "normal",
          weight: 400,
        },
      ],
    }
  );
}
