import "./styles.css";
export const metadata = {
  title: "NUB Control · Negro Urban Barber",
  description: "Desempeño y comisiones de Negro Urban Barber",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/nub.svg", apple: "/nub-192.png" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR">
      <body>{children}</body>
    </html>
  );
}
