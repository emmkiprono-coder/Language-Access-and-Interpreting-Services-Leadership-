import "./globals.css";
import { Providers } from "@/components/Providers";

export const metadata = {
  title: "LA&IS Leadership Portal",
  description: "Language Access and Interpreting Services — meetings, register, huddle, roster.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
