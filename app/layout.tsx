export const metadata = { title: "Mages & Mortar – Backend" };

const css = `
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: #17141f; color: #e9dfc8; font: 15px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
a { color: #f2c55c; text-decoration: none; } a:hover { text-decoration: underline; }
header { background: #221d2c; border-bottom: 2px solid #3a3146; padding: 14px 28px; display: flex; gap: 24px; align-items: center; flex-wrap: wrap; }
header b { font-size: 18px; color: #f2c55c; margin-right: 12px; }
header nav a { color: #e9dfc8; margin-right: 18px; } header nav a:hover { color: #f2c55c; }
main { padding: 24px 28px; max-width: 1280px; }
h1 { font-size: 22px; margin: 0 0 16px; color: #f2c55c; } h2 { font-size: 17px; margin: 28px 0 10px; color: #f2c55c; }
.grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
.card { background: #221d2c; border: 1px solid #3a3146; border-radius: 8px; padding: 14px 16px; }
.stat b { display: block; font-size: 26px; color: #fff; } .stat span { color: #a89cb8; font-size: 13px; }
.muted { color: #a89cb8; font-size: 13px; }
table { border-collapse: collapse; width: 100%; background: #221d2c; border: 1px solid #3a3146; border-radius: 8px; overflow: hidden; }
th, td { padding: 7px 12px; text-align: left; border-bottom: 1px solid #2e2739; font-variant-numeric: tabular-nums; }
th { background: #2a2335; color: #a89cb8; font-weight: 600; font-size: 13px; }
tr:last-child td { border-bottom: 0; }
.fb { display: grid; grid-template-columns: 340px 1fr; gap: 16px; margin-bottom: 16px; }
.fb img { width: 100%; border-radius: 6px; border: 1px solid #3a3146; display: block; }
.fb .noimg { height: 120px; display: flex; align-items: center; justify-content: center; border: 1px dashed #3a3146; border-radius: 6px; color: #6f6580; }
.fb p { white-space: pre-wrap; margin: 6px 0 10px; font-size: 16px; color: #fff; }
.tag { display: inline-block; background: #2f2740; border-radius: 4px; padding: 1px 8px; margin-right: 6px; font-size: 12px; color: #cbbfdc; }
details summary { cursor: pointer; color: #a89cb8; font-size: 13px; } pre { white-space: pre-wrap; font-size: 12px; background: #17141f; padding: 10px; border-radius: 6px; max-height: 320px; overflow: auto; }
.tabs { display: flex; gap: 8px; margin: 0 0 16px; } .tabs a { background: #221d2c; border: 1px solid #3a3146; border-radius: 6px; padding: 5px 12px; color: #cbbfdc; }
.tabs a.on { border-color: #f2c55c; color: #f2c55c; }
.btn { font: inherit; font-size: 13px; cursor: pointer; background: #2f2740; color: #cbbfdc; border: 1px solid #4a3f5c; border-radius: 6px; padding: 5px 12px; } .btn:hover { border-color: #f2c55c; }
.btn.ok { background: #24402c; border-color: #3f7a4f; color: #bfe8c8; } .btn:disabled { opacity: .5; cursor: default; }
.err { color: #ff9080; font-size: 13px; } .fb.done { opacity: .65; } .tag.green { background: #24402c; color: #bfe8c8; } .fb .act { margin-top: 10px; }
.links li { margin: 4px 0; }
.bars { display: flex; align-items: flex-end; gap: 4px; height: 180px; background: #221d2c; border: 1px solid #3a3146; border-radius: 8px; padding: 12px 12px 0; }
.bars .col { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; height: 100%; position: relative; }
.bars .run { background: #f2c55c; border-radius: 3px 3px 0 0; } .bars .menu { background: #6f5a9a; }
.bars .lbl { font-size: 10px; color: #a89cb8; text-align: center; height: 18px; line-height: 18px; }
.hbar { height: 10px; background: #f2c55c; border-radius: 3px; } code { color: #cbbfdc; }
@media (max-width: 760px) { .fb { grid-template-columns: 1fr; } }
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <head><style dangerouslySetInnerHTML={{ __html: css }} /></head>
      <body>
        <header>
          <b>Mages &amp; Mortar</b>
          <nav><a href="/">Übersicht</a><a href="/feedback">Feedback</a><a href="/laeufe">Läufe</a><a href="/spielzeit">Spielzeit</a><a href="/bestenliste">Bestenlisten</a></nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
