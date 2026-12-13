export const metadata = { title: "Mages & Mortar – Backend" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="de"><body style={{ fontFamily: "sans-serif", margin: 32 }}>{children}</body></html>);
}
