import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Absensi Satpam",
  description: "Aplikasi presensi satpam dengan kode unik, foto, dan GPS",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

const themeScript = `try{var t=localStorage.getItem('theme');if(!t){t=window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';}document.documentElement.dataset.theme=t;}catch(e){document.documentElement.dataset.theme='dark';}
(function(){
function ambil(){return document.documentElement.dataset.theme==='light'?'light':'dark';}
function terapkan(t){document.documentElement.dataset.theme=t;try{localStorage.setItem('theme',t);}catch(e){}window.dispatchEvent(new Event('themechange'));}
document.addEventListener('click',function(e){
var el=e.target&&e.target.closest?e.target.closest('[data-theme-toggle]'):null;
if(!el)return;
terapkan(ambil()==='dark'?'light':'dark');
});
window.addEventListener('storage',function(e){
if(e.key==='theme'&&(e.newValue==='light'||e.newValue==='dark')&&e.newValue!==ambil()){terapkan(e.newValue);}
});
})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
