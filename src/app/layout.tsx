import { appUrl } from "../lib/origin";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "@fontsource/manrope/latin-500.css";
import "@fontsource/manrope/latin-800.css";
import "./style.css";
import Rules from "../components/Rules";
import Link from "next/link";
export const metadata = {
  metadataBase: appUrl(),
  title: "¿Podés adivinar este futbolista? | Clubion",
  description:
    "Descubrí quién es el jugador a partir de los clubes en los que jugó. Tenés cuatro vidas para lograrlo.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR">
      <body>
        <header>
          <nav>
            <Link className="brand" href="/">
              <svg width="37" height="42" viewBox="0 0 40 44">
                <path
                  fill="currentColor"
                  d="M2 4L20 1 38 4V22Q37 34 20 43Q3 34 2 22Z"
                />
                <path
                  fill="#09261f"
                  d="M6 8L20 5 34 8V22Q34 30 20 38Q6 30 6 22Z"
                />
                <path
                  fill="currentColor"
                  d="M20 8l3 8 9 1-7 5 2 9-7-5-7 5 2-9-7-5 9-1Z"
                />
              </svg>
              Clubion
            </Link>
            <div className="flex items-center gap-3">
              <Link href="/perfil">Mi perfil</Link>
              <Rules />
            </div>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
